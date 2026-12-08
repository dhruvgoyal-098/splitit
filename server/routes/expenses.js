const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ensureGroupMember, logActivity, getGroupDetails } = require('../utils/groupHelper');
const { calculateSplits } = require('../utils/splitCalculator');

const router = express.Router();
router.use(requireAuth);

async function getGroupMemberIdSet(groupId, client = db) {
  const { rows } = await client.query('SELECT user_id FROM group_members WHERE group_id = $1', [groupId]);
  return new Set(rows.map((r) => Number(r.user_id)));
}

router.post('/groups/:groupId/expenses', async (req, res, next) => {
  try {
    const groupId = Number(req.params.groupId);
    const membership = await ensureGroupMember(groupId, req.user.id);
    if (!membership) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }

    const description = String(req.body.description || '').trim();
    if (description.length < 1) {
      return res.status(400).json({ error: 'Expense description is required' });
    }

    const category = String(req.body.category || 'other').trim();
    const expenseDate = req.body.expenseDate ? String(req.body.expenseDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const notes = String(req.body.notes || '').trim();
    const isRecurring = Boolean(req.body.isRecurring);
    const recurrenceInterval = isRecurring ? String(req.body.recurrenceInterval || 'monthly') : null;
    const receiptData = req.body.receiptData ? String(req.body.receiptData) : null;

    if (receiptData && (!receiptData.startsWith('data:image/') || receiptData.length > 2_500_000)) {
      return res.status(400).json({ error: 'Receipt must be a valid image under 1.8 MB' });
    }

    const memberIds = await getGroupMemberIdSet(groupId);
    const computed = calculateSplits(req.body, memberIds);

    await db.withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO expenses (
           group_id, description, amount_cents, category, split_type,
           expense_date, notes, is_recurring, recurrence_interval, receipt_data, metadata_json, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
         RETURNING id`,
        [
          groupId,
          description,
          computed.amountCents,
          category,
          req.body.splitType,
          expenseDate,
          notes,
          isRecurring,
          recurrenceInterval,
          receiptData,
          JSON.stringify(computed.metadata || {}),
          req.user.id,
        ]
      );

      const expenseId = rows[0].id;

      for (const payer of computed.payers) {
        await tx.query(
          `INSERT INTO expense_payers (expense_id, user_id, paid_cents)
           VALUES ($1, $2, $3)`,
          [expenseId, payer.userId, payer.paidCents]
        );
      }

      for (const split of computed.splits) {
        await tx.query(
          `INSERT INTO expense_splits (expense_id, user_id, owed_cents, share_value)
           VALUES ($1, $2, $3, $4)`,
          [expenseId, split.userId, split.owedCents, split.shareValue ?? null]
        );
      }

      await logActivity(
        groupId,
        req.user.id,
        'expense_added',
        `${req.user.name} added "${description}" (${membership.currency} ${(computed.amountCents / 100).toFixed(2)}, ${req.body.splitType})`,
        tx
      );
    });

    const details = await getGroupDetails(groupId, req.user.id);
    return res.status(201).json(details);
  } catch (err) {
    if (err.message && !err.code) {
      return res.status(400).json({ error: err.message });
    }
    return next(err);
  }
});

router.put('/expenses/:expenseId', async (req, res, next) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const { rows: existingRows } = await db.query('SELECT * FROM expenses WHERE id = $1', [expenseId]);
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const existing = existingRows[0];

    const membership = await ensureGroupMember(existing.group_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const description = String(req.body.description ?? existing.description).trim();
    if (description.length < 1) {
      return res.status(400).json({ error: 'Expense description is required' });
    }

    const category = String(req.body.category ?? existing.category).trim();
    const expenseDate = req.body.expenseDate
      ? String(req.body.expenseDate).slice(0, 10)
      : existing.expense_date instanceof Date
        ? existing.expense_date.toISOString().slice(0, 10)
        : String(existing.expense_date).slice(0, 10);
    const notes = req.body.notes !== undefined ? String(req.body.notes).trim() : existing.notes;
    const isRecurring = req.body.isRecurring !== undefined ? Boolean(req.body.isRecurring) : existing.is_recurring;
    const recurrenceInterval = isRecurring
      ? String(req.body.recurrenceInterval || existing.recurrence_interval || 'monthly')
      : null;

    let receiptData = existing.receipt_data;
    if (req.body.receiptData !== undefined) {
      receiptData = req.body.receiptData ? String(req.body.receiptData) : null;
      if (receiptData && (!receiptData.startsWith('data:image/') || receiptData.length > 2_500_000)) {
        return res.status(400).json({ error: 'Receipt must be a valid image under 1.8 MB' });
      }
    }

    const memberIds = await getGroupMemberIdSet(existing.group_id);
    const computed = calculateSplits(req.body, memberIds);

    await db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE expenses
         SET description = $1,
             amount_cents = $2,
             category = $3,
             split_type = $4,
             expense_date = $5,
             notes = $6,
             is_recurring = $7,
             recurrence_interval = $8,
             receipt_data = $9,
             metadata_json = $10::jsonb,
             updated_at = NOW()
         WHERE id = $11`,
        [
          description,
          computed.amountCents,
          category,
          req.body.splitType,
          expenseDate,
          notes,
          isRecurring,
          recurrenceInterval,
          receiptData,
          JSON.stringify(computed.metadata || {}),
          expenseId,
        ]
      );

      await tx.query('DELETE FROM expense_payers WHERE expense_id = $1', [expenseId]);
      await tx.query('DELETE FROM expense_splits WHERE expense_id = $1', [expenseId]);

      for (const payer of computed.payers) {
        await tx.query(
          'INSERT INTO expense_payers (expense_id, user_id, paid_cents) VALUES ($1, $2, $3)',
          [expenseId, payer.userId, payer.paidCents]
        );
      }

      for (const split of computed.splits) {
        await tx.query(
          'INSERT INTO expense_splits (expense_id, user_id, owed_cents, share_value) VALUES ($1, $2, $3, $4)',
          [expenseId, split.userId, split.owedCents, split.shareValue ?? null]
        );
      }

      await logActivity(
        existing.group_id,
        req.user.id,
        'expense_updated',
        `${req.user.name} updated "${description}" (${membership.currency} ${(computed.amountCents / 100).toFixed(2)})`,
        tx
      );
    });

    const details = await getGroupDetails(existing.group_id, req.user.id);
    return res.json(details);
  } catch (err) {
    if (err.message && !err.code) {
      return res.status(400).json({ error: err.message });
    }
    return next(err);
  }
});

router.delete('/expenses/:expenseId', async (req, res, next) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const { rows } = await db.query('SELECT * FROM expenses WHERE id = $1', [expenseId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const exp = rows[0];
    const membership = await ensureGroupMember(exp.group_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await db.withTransaction(async (tx) => {
      await tx.query('DELETE FROM expenses WHERE id = $1', [expenseId]);
      await logActivity(
        exp.group_id,
        req.user.id,
        'expense_deleted',
        `${req.user.name} deleted "${exp.description}" (${membership.currency} ${(exp.amount_cents / 100).toFixed(2)})`,
        tx
      );
    });

    const details = await getGroupDetails(exp.group_id, req.user.id);
    return res.json(details);
  } catch (err) {
    return next(err);
  }
});

router.post('/expenses/:expenseId/duplicate', async (req, res, next) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const { rows } = await db.query('SELECT * FROM expenses WHERE id = $1', [expenseId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const exp = rows[0];
    const membership = await ensureGroupMember(exp.group_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const today = new Date().toISOString().slice(0, 10);
    await db.withTransaction(async (tx) => {
      const { rows: inserted } = await tx.query(
        `INSERT INTO expenses (
           group_id, description, amount_cents, category, split_type,
           expense_date, notes, is_recurring, recurrence_interval, metadata_json, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)
         RETURNING id`,
        [
          exp.group_id,
          exp.description,
          exp.amount_cents,
          exp.category,
          exp.split_type,
          today,
          exp.notes,
          exp.is_recurring,
          exp.recurrence_interval,
          typeof exp.metadata_json === 'string' ? exp.metadata_json : JSON.stringify(exp.metadata_json || {}),
          req.user.id,
        ]
      );
      const newId = inserted[0].id;

      const { rows: payers } = await tx.query('SELECT user_id, paid_cents FROM expense_payers WHERE expense_id = $1', [expenseId]);
      for (const p of payers) {
        await tx.query('INSERT INTO expense_payers (expense_id, user_id, paid_cents) VALUES ($1, $2, $3)', [newId, p.user_id, p.paid_cents]);
      }

      const { rows: splits } = await tx.query('SELECT user_id, owed_cents, share_value FROM expense_splits WHERE expense_id = $1', [expenseId]);
      for (const s of splits) {
        await tx.query('INSERT INTO expense_splits (expense_id, user_id, owed_cents, share_value) VALUES ($1, $2, $3, $4)', [newId, s.user_id, s.owed_cents, s.share_value]);
      }

      await logActivity(
        exp.group_id,
        req.user.id,
        'expense_added',
        `${req.user.name} logged next occurrence of "${exp.description}"`,
        tx
      );
    });

    const details = await getGroupDetails(exp.group_id, req.user.id);
    return res.status(201).json(details);
  } catch (err) {
    return next(err);
  }
});

router.post('/expenses/:expenseId/comments', async (req, res, next) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const body = String(req.body.body || '').trim();
    if (!body) {
      return res.status(400).json({ error: 'Comment cannot be empty' });
    }

    const { rows } = await db.query('SELECT group_id, description FROM expenses WHERE id = $1', [expenseId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const exp = rows[0];
    const membership = await ensureGroupMember(exp.group_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await db.query(
      'INSERT INTO expense_comments (expense_id, user_id, body) VALUES ($1, $2, $3)',
      [expenseId, req.user.id, body]
    );
    await logActivity(
      exp.group_id,
      req.user.id,
      'comment_added',
      `${req.user.name} commented on "${exp.description}"`
    );

    const details = await getGroupDetails(exp.group_id, req.user.id);
    return res.status(201).json(details);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
