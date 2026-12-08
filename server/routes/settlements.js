const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ensureGroupMember, logActivity, getGroupDetails } = require('../utils/groupHelper');
const { toCents } = require('../utils/splitCalculator');

const router = express.Router();
router.use(requireAuth);

router.post('/groups/:groupId/settlements', async (req, res, next) => {
  try {
    const groupId = Number(req.params.groupId);
    const membership = await ensureGroupMember(groupId, req.user.id);
    if (!membership) {
      return res.status(404).json({ error: 'Group not found or access denied' });
    }

    const fromUserId = Number(req.body.fromUserId);
    const toUserId = req.body.toUserId !== undefined ? Number(req.body.toUserId) : req.user.id;
    const amountCents = toCents(req.body.amount);
    const paymentMethod = String(req.body.paymentMethod || 'UPI / QR').trim().slice(0, 40);
    const note = String(req.body.note || '').trim().slice(0, 255);

    if (toUserId !== req.user.id) {
      return res.status(403).json({
        error: 'Only the receiver of this payment can mark it received or record payments to themselves',
      });
    }
    if (!fromUserId || !toUserId || fromUserId === toUserId) {
      return res.status(400).json({ error: 'Choose another group member who paid you' });
    }
    if (amountCents <= 0) {
      return res.status(400).json({ error: 'Settlement amount must be greater than zero' });
    }

    const fromMem = await ensureGroupMember(groupId, fromUserId);
    const toMem = await ensureGroupMember(groupId, toUserId);
    if (!fromMem || !toMem) {
      return res.status(400).json({ error: 'Both users must be members of the group' });
    }

    const { rows: users } = await db.query('SELECT id, name FROM users WHERE id = ANY($1::int[])', [
      [fromUserId, toUserId],
    ]);
    const nameMap = new Map(users.map((u) => [Number(u.id), u.name]));

    await db.withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO settlements (group_id, from_user_id, to_user_id, amount_cents, payment_method, note, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [groupId, fromUserId, toUserId, amountCents, paymentMethod, note, req.user.id]
      );

      await logActivity(
        groupId,
        req.user.id,
        'settlement_recorded',
        `${nameMap.get(fromUserId)} paid ${nameMap.get(toUserId)} ${membership.currency} ${(amountCents / 100).toFixed(2)} via ${paymentMethod}`,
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

router.delete('/settlements/:settlementId', async (req, res, next) => {
  try {
    const settlementId = Number(req.params.settlementId);
    const { rows } = await db.query('SELECT * FROM settlements WHERE id = $1', [settlementId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Settlement not found' });
    }

    const settlement = rows[0];
    const membership = await ensureGroupMember(settlement.group_id, req.user.id);
    if (!membership) {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (Number(settlement.to_user_id) !== req.user.id) {
      return res.status(403).json({ error: 'Only the payment receiver can revert a recorded settlement' });
    }

    await db.withTransaction(async (tx) => {
      await tx.query('DELETE FROM settlements WHERE id = $1', [settlementId]);
      await logActivity(
        settlement.group_id,
        req.user.id,
        'settlement_deleted',
        `${req.user.name} reverted a settlement of ${membership.currency} ${(settlement.amount_cents / 100).toFixed(2)}`,
        tx
      );
    });

    const details = await getGroupDetails(settlement.group_id, req.user.id);
    return res.json(details);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
