const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ensureGroupMember, logActivity, getGroupDetails } = require('../utils/groupHelper');

const router = express.Router();
router.use(requireAuth);

function generateInviteCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

/**
 * Dashboard & Group List
 */
router.get('/dashboard', async (req, res, next) => {
  try {
    const { rows: groupRows } = await db.query(
      `SELECT g.*
       FROM groups g
       JOIN group_members gm ON gm.group_id = g.id
       WHERE gm.user_id = $1
       ORDER BY g.created_at DESC`,
      [req.user.id]
    );

    const groupsSummary = [];
    let totalOwedToUserCents = 0;
    let totalUserOwesCents = 0;

    for (const g of groupRows) {
      const details = await getGroupDetails(g.id, req.user.id);
      const myStat = details.analysis.balances.find((b) => b.userId === req.user.id);
      const myNetCents = myStat ? myStat.netBalanceCents : 0;

      if (myNetCents > 0) totalOwedToUserCents += myNetCents;
      if (myNetCents < 0) totalUserOwesCents += Math.abs(myNetCents);

      groupsSummary.push({
        id: g.id,
        name: g.name,
        description: g.description,
        category: g.category,
        currency: g.currency,
        invite_code: g.invite_code,
        simplify_debts: g.simplify_debts,
        memberCount: details.members.length,
        expenseCount: details.expenses.length,
        totalSpendCents: details.analysis.stats.totalSpendCents,
        myNetBalanceCents: myNetCents,
        transactionsSaved: details.analysis.stats.transactionsSaved,
        qrUploadedCount: details.members.filter((m) => Boolean(m.payment_qr_data)).length,
      });
    }

    const groupIds = groupRows.map((g) => g.id);
    let recentActivity = [];
    if (groupIds.length > 0) {
      const { rows } = await db.query(
        `SELECT al.*, u.name AS user_name, u.avatar_color, g.name AS group_name
         FROM activity_logs al
         LEFT JOIN users u ON u.id = al.user_id
         JOIN groups g ON g.id = al.group_id
         WHERE al.group_id = ANY($1::int[])
         ORDER BY al.created_at DESC, al.id DESC
         LIMIT 20`,
        [groupIds]
      );
      recentActivity = rows;
    }

    return res.json({
      summary: {
        totalOwedToUserCents,
        totalUserOwesCents,
        netBalanceCents: totalOwedToUserCents - totalUserOwesCents,
        groupCount: groupsSummary.length,
      },
      groups: groupsSummary,
      recentActivity,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT g.*, gm.role AS my_role
       FROM groups g
       JOIN group_members gm ON gm.group_id = g.id
       WHERE gm.user_id = $1
       ORDER BY g.created_at DESC`,
      [req.user.id]
    );
    return res.json({ groups: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim();
    const category = String(req.body.category || 'general').trim();
    const currency = String(req.body.currency || req.user.default_currency || 'INR').trim().toUpperCase().slice(0, 10);
    const simplifyDebts = req.body.simplifyDebts !== false;

    if (name.length < 2) {
      return res.status(400).json({ error: 'Group name must be at least 2 characters' });
    }

    const group = await db.withTransaction(async (tx) => {
      const inviteCode = generateInviteCode();
      const { rows } = await tx.query(
        `INSERT INTO groups (name, description, category, currency, invite_code, simplify_debts, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [name, description, category, currency, inviteCode, simplifyDebts, req.user.id]
      );
      const created = rows[0];

      await tx.query(
        `INSERT INTO group_members (group_id, user_id, role)
         VALUES ($1, $2, 'admin')`,
        [created.id, req.user.id]
      );

      await logActivity(created.id, req.user.id, 'group_created', `${req.user.name} created group "${name}"`, tx);
      return created;
    });

    const details = await getGroupDetails(group.id, req.user.id);
    return res.status(201).json(details);
  } catch (err) {
    return next(err);
  }
});

router.post('/join', async (req, res, next) => {
  try {
    const inviteCode = String(req.body.inviteCode || '').trim().toUpperCase();
    if (!inviteCode) {
      return res.status(400).json({ error: 'Invite code is required' });
    }

    const { rows: groupRows } = await db.query('SELECT * FROM groups WHERE invite_code = $1', [inviteCode]);
    if (groupRows.length === 0) {
      return res.status(404).json({ error: 'No group found with that invite code' });
    }

    const group = groupRows[0];
    const existing = await ensureGroupMember(group.id, req.user.id);
    if (!existing) {
      await db.query(
        `INSERT INTO group_members (group_id, user_id, role)
         VALUES ($1, $2, 'member')`,
        [group.id, req.user.id]
      );
      await logActivity(group.id, req.user.id, 'member_joined', `${req.user.name} joined via invite code`);
    }

    const details = await getGroupDetails(group.id, req.user.id);
    return res.json(details);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const details = await getGroupDetails(groupId, req.user.id);
    if (!details) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }
    return res.json(details);
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const membership = await ensureGroupMember(groupId, req.user.id);
    if (!membership) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }

    const name = req.body.name !== undefined ? String(req.body.name).trim() : membership.name;
    const description =
      req.body.description !== undefined ? String(req.body.description).trim() : membership.description;
    const category = req.body.category !== undefined ? String(req.body.category).trim() : membership.category;
    const currency =
      req.body.currency !== undefined
        ? String(req.body.currency).trim().toUpperCase().slice(0, 10)
        : membership.currency;
    const simplifyDebts =
      req.body.simplifyDebts !== undefined ? Boolean(req.body.simplifyDebts) : membership.simplify_debts;

    if (name.length < 2) {
      return res.status(400).json({ error: 'Group name must be at least 2 characters' });
    }

    await db.query(
      `UPDATE groups
       SET name = $1, description = $2, category = $3, currency = $4, simplify_debts = $5
       WHERE id = $6`,
      [name, description, category, currency, simplifyDebts, groupId]
    );

    if (req.body.simplifyDebts !== undefined && Boolean(req.body.simplifyDebts) !== membership.simplify_debts) {
      await logActivity(
        groupId,
        req.user.id,
        'group_updated',
        `${req.user.name} turned ${simplifyDebts ? 'ON' : 'OFF'} Greedy Debt Simplification`
      );
    }

    const details = await getGroupDetails(groupId, req.user.id);
    return res.json(details);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/members', async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const membership = await ensureGroupMember(groupId, req.user.id);
    if (!membership) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }

    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Member email is required' });
    }

    const { rows: userRows } = await db.query('SELECT id, name, email FROM users WHERE email = $1', [email]);
    if (userRows.length === 0) {
      return res.status(404).json({
        error: `No registered Split-It user found with email ${email}. Share invite code "${membership.invite_code}" so they can register & join!`,
      });
    }

    const targetUser = userRows[0];
    const already = await ensureGroupMember(groupId, targetUser.id);
    if (already) {
      return res.status(409).json({ error: `${targetUser.name} is already a member of this group` });
    }

    await db.query(
      `INSERT INTO group_members (group_id, user_id, role)
       VALUES ($1, $2, 'member')`,
      [groupId, targetUser.id]
    );
    await logActivity(
      groupId,
      req.user.id,
      'member_added',
      `${req.user.name} added ${targetUser.name} to the group`
    );

    const details = await getGroupDetails(groupId, req.user.id);
    return res.status(201).json(details);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/members/:userId', async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const targetUserId = Number(req.params.userId);
    const details = await getGroupDetails(groupId, req.user.id);
    if (!details) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }

    if (targetUserId !== req.user.id && details.group.my_role !== 'admin') {
      return res.status(403).json({ error: 'Only group admins can remove other members' });
    }

    const targetBalance = details.analysis.balances.find((b) => b.userId === targetUserId);
    if (!targetBalance) {
      return res.status(404).json({ error: 'Member not found in group' });
    }

    if (targetBalance.netBalanceCents !== 0) {
      return res.status(400).json({
        error: `${targetBalance.name} still has a non-zero balance (${(targetBalance.netBalanceCents / 100).toFixed(2)}). Settle up before removing.`,
      });
    }

    await db.query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, targetUserId]);
    await logActivity(
      groupId,
      req.user.id,
      'member_removed',
      `${req.user.name} ${targetUserId === req.user.id ? 'left the group' : `removed ${targetBalance.name}`}`
    );

    if (targetUserId === req.user.id) {
      return res.json({ left: true });
    }

    const updated = await getGroupDetails(groupId, req.user.id);
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const membership = await ensureGroupMember(groupId, req.user.id);
    if (!membership) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }
    if (membership.role !== 'admin') {
      return res.status(403).json({ error: 'Only group admins can delete a group' });
    }

    await db.query('DELETE FROM groups WHERE id = $1', [groupId]);
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/export', async (req, res, next) => {
  try {
    const groupId = Number(req.params.id);
    const details = await getGroupDetails(groupId, req.user.id);
    if (!details) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Type', 'Date', 'Description', 'Category', 'Split Type', 'Amount', 'Currency', 'Payers', 'Breakdown'].map(escapeCsv).join(','),
    ];

    for (const exp of details.expenses) {
      const dateStr =
        exp.expense_date instanceof Date ? exp.expense_date.toISOString().slice(0, 10) : String(exp.expense_date).slice(0, 10);
      const payersStr = exp.payers.map((p) => `${p.user_name}: ${(p.paid_cents / 100).toFixed(2)}`).join('; ');
      const splitsStr = exp.splits.map((s) => `${s.user_name}: ${(s.owed_cents / 100).toFixed(2)}`).join('; ');
      lines.push(
        [
          'Expense',
          dateStr,
          exp.description,
          exp.category,
          exp.split_type,
          (exp.amount_cents / 100).toFixed(2),
          details.group.currency,
          payersStr,
          splitsStr,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    lines.push('');
    lines.push(['Greedy Optimal Transfers', 'From', 'To', 'Amount', 'Currency'].map(escapeCsv).join(','));
    for (const tx of details.analysis.greedyTransactions) {
      lines.push(
        ['Transfer', tx.fromName, tx.toName, (tx.amountCents / 100).toFixed(2), details.group.currency]
          .map(escapeCsv)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="split-it-${details.group.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.csv"`);
    return res.send(lines.join('\n'));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
