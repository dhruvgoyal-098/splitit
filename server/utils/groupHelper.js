const db = require('../db');
const { analyzeGroupBalances } = require('./greedySettlement');

async function ensureGroupMember(groupId, userId, client = db) {
  const { rows } = await client.query(
    `SELECT gm.role, g.*
     FROM group_members gm
     JOIN groups g ON g.id = gm.group_id
     WHERE gm.group_id = $1 AND gm.user_id = $2`,
    [groupId, userId]
  );
  return rows[0] || null;
}

async function logActivity(groupId, userId, actionType, summary, client = db) {
  await client.query(
    `INSERT INTO activity_logs (group_id, user_id, action_type, summary)
     VALUES ($1, $2, $3, $4)`,
    [groupId, userId, actionType, summary]
  );
}

async function getGroupDetails(groupId, currentUserId) {
  const membership = await ensureGroupMember(groupId, currentUserId);
  if (!membership) return null;

  const { rows: members } = await db.query(
    `SELECT u.id, u.name, u.email, u.avatar_color, u.default_currency,
            u.payment_qr_data, u.payment_handle, u.payment_note,
            gm.role, gm.joined_at
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = $1
     ORDER BY gm.joined_at ASC, u.id ASC`,
    [groupId]
  );

  const { rows: expenseRows } = await db.query(
    `SELECT e.*, u.name AS created_by_name
     FROM expenses e
     LEFT JOIN users u ON u.id = e.created_by
     WHERE e.group_id = $1
     ORDER BY e.expense_date DESC, e.id DESC`,
    [groupId]
  );

  const expenseIds = expenseRows.map((e) => e.id);
  const payersByExpense = new Map();
  const splitsByExpense = new Map();
  const commentsByExpense = new Map();

  if (expenseIds.length > 0) {
    const { rows: payerRows } = await db.query(
      `SELECT ep.*, u.name AS user_name, u.avatar_color
       FROM expense_payers ep
       JOIN users u ON u.id = ep.user_id
       WHERE ep.expense_id = ANY($1::int[])
       ORDER BY ep.paid_cents DESC, ep.id ASC`,
      [expenseIds]
    );
    for (const p of payerRows) {
      if (!payersByExpense.has(p.expense_id)) payersByExpense.set(p.expense_id, []);
      payersByExpense.get(p.expense_id).push(p);
    }

    const { rows: splitRows } = await db.query(
      `SELECT es.*, u.name AS user_name, u.avatar_color
       FROM expense_splits es
       JOIN users u ON u.id = es.user_id
       WHERE es.expense_id = ANY($1::int[])
       ORDER BY es.owed_cents DESC, es.id ASC`,
      [expenseIds]
    );
    for (const s of splitRows) {
      if (!splitsByExpense.has(s.expense_id)) splitsByExpense.set(s.expense_id, []);
      splitsByExpense.get(s.expense_id).push(s);
    }

    const { rows: commentRows } = await db.query(
      `SELECT ec.*, u.name AS user_name, u.avatar_color
       FROM expense_comments ec
       JOIN users u ON u.id = ec.user_id
       WHERE ec.expense_id = ANY($1::int[])
       ORDER BY ec.created_at ASC`,
      [expenseIds]
    );
    for (const c of commentRows) {
      if (!commentsByExpense.has(c.expense_id)) commentsByExpense.set(c.expense_id, []);
      commentsByExpense.get(c.expense_id).push(c);
    }
  }

  const expenses = expenseRows.map((e) => ({
    ...e,
    metadata: typeof e.metadata_json === 'string' ? JSON.parse(e.metadata_json) : e.metadata_json || {},
    payers: payersByExpense.get(e.id) || [],
    splits: splitsByExpense.get(e.id) || [],
    comments: commentsByExpense.get(e.id) || [],
  }));

  const { rows: settlements } = await db.query(
    `SELECT s.*,
            fu.name AS from_name, fu.avatar_color AS from_color,
            tu.name AS to_name, tu.avatar_color AS to_color
     FROM settlements s
     JOIN users fu ON fu.id = s.from_user_id
     JOIN users tu ON tu.id = s.to_user_id
     WHERE s.group_id = $1
     ORDER BY s.settled_at DESC, s.id DESC`,
    [groupId]
  );

  const { rows: activity } = await db.query(
    `SELECT al.*, u.name AS user_name, u.avatar_color
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.group_id = $1
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT 50`,
    [groupId]
  );

  const analysis = analyzeGroupBalances({
    members,
    expenses,
    settlements,
    simplifyDebts: membership.simplify_debts,
  });

  // Build Chart.js analytics aggregates
  const formatDateKey = (d) =>
    d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);
  const categoryTotals = new Map();
  const timelineTotals = new Map();
  const splitTypeCounts = new Map();

  for (const exp of expenses) {
    categoryTotals.set(exp.category, (categoryTotals.get(exp.category) || 0) + Number(exp.amount_cents));
    const dateKey = formatDateKey(exp.expense_date);
    timelineTotals.set(dateKey, (timelineTotals.get(dateKey) || 0) + Number(exp.amount_cents));
    splitTypeCounts.set(exp.split_type, (splitTypeCounts.get(exp.split_type) || 0) + 1);
  }

  const categoryBreakdown = Array.from(categoryTotals.entries())
    .map(([category, amountCents]) => ({ category, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const spendingTimeline = Array.from(timelineTotals.entries())
    .map(([date, amountCents]) => ({ date, amountCents }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const splitTypeBreakdown = Array.from(splitTypeCounts.entries()).map(([splitType, count]) => ({
    splitType,
    count,
  }));

  return {
    group: {
      id: membership.id,
      name: membership.name,
      description: membership.description,
      category: membership.category,
      currency: membership.currency,
      invite_code: membership.invite_code,
      simplify_debts: membership.simplify_debts,
      created_by: membership.created_by,
      created_at: membership.created_at,
      my_role: membership.role,
    },
    members,
    expenses,
    settlements,
    activity,
    analysis,
    analytics: {
      categoryBreakdown,
      spendingTimeline,
      splitTypeBreakdown,
    },
  };
}

module.exports = {
  ensureGroupMember,
  logActivity,
  getGroupDetails,
};
