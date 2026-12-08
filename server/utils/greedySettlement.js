/**
 * Greedy Debt / Cash-Flow Minimization Algorithm & Pairwise Comparison
 *
 * Minimizes the total number of payment transactions required to settle all balances
 * inside a group by iteratively matching the largest net debtor with the largest net creditor.
 */

/**
 * Computes greedy simplified settlements from net balances Map<userId, balanceCents>.
 * Returns { transactions: [{ fromUserId, toUserId, amountCents }], steps: [...] }
 */
function computeGreedyTransactions(netBalances) {
  const creditors = [];
  const debtors = [];

  for (const [userId, balance] of netBalances.entries()) {
    if (balance > 0) {
      creditors.push({ userId, amountCents: balance });
    } else if (balance < 0) {
      debtors.push({ userId, amountCents: -balance });
    }
  }

  const transactions = [];
  const steps = [];
  let stepNum = 1;

  while (creditors.length > 0 && debtors.length > 0) {
    // Sort descending by remaining amount (deterministic tie-break by userId)
    creditors.sort((a, b) => b.amountCents - a.amountCents || a.userId - b.userId);
    debtors.sort((a, b) => b.amountCents - a.amountCents || a.userId - b.userId);

    const maxCreditor = creditors[0];
    const maxDebtor = debtors[0];

    const settleAmount = Math.min(maxCreditor.amountCents, maxDebtor.amountCents);
    if (settleAmount <= 0) break;

    transactions.push({
      fromUserId: maxDebtor.userId,
      toUserId: maxCreditor.userId,
      amountCents: settleAmount,
    });

    steps.push({
      step: stepNum++,
      fromUserId: maxDebtor.userId,
      toUserId: maxCreditor.userId,
      amountCents: settleAmount,
      debtorRemainingAfter: maxDebtor.amountCents - settleAmount,
      creditorRemainingAfter: maxCreditor.amountCents - settleAmount,
    });

    maxCreditor.amountCents -= settleAmount;
    maxDebtor.amountCents -= settleAmount;

    if (maxCreditor.amountCents === 0) creditors.shift();
    if (maxDebtor.amountCents === 0) debtors.shift();
  }

  return { transactions, steps };
}

/**
 * Computes unsimplified direct pairwise debts (netted only per pair of members, not across cycles/chains).
 * Used to demonstrate how many transactions the Greedy algorithm saves!
 */
function computePairwiseTransactions(expenses, settlements) {
  // Directed pair ledger: key = "minId:maxId", positive means minId is owed by maxId
  const pairLedger = new Map();

  function addPairDebt(debtorId, creditorId, amountCents) {
    if (debtorId === creditorId || amountCents === 0) return;
    const minId = Math.min(debtorId, creditorId);
    const maxId = Math.max(debtorId, creditorId);
    const key = `${minId}:${maxId}`;
    const sign = creditorId === minId ? 1 : -1;
    pairLedger.set(key, (pairLedger.get(key) || 0) + sign * amountCents);
  }

  for (const exp of expenses) {
    const totalPaid = (exp.payers || []).reduce((s, p) => s + Number(p.paid_cents), 0);
    if (totalPaid <= 0) continue;

    for (const split of exp.splits || []) {
      const owed = Number(split.owed_cents);
      if (owed <= 0) continue;
      for (const payer of exp.payers || []) {
        const paid = Number(payer.paid_cents);
        if (paid <= 0) continue;
        const shareToPayer = Math.round((owed * paid) / totalPaid);
        addPairDebt(Number(split.user_id), Number(payer.user_id), shareToPayer);
      }
    }
  }

  for (const st of settlements) {
    // Settlement from_user_id paid to_user_id, reducing from_user's debt to to_user
    addPairDebt(Number(st.to_user_id), Number(st.from_user_id), Number(st.amount_cents));
  }

  const transactions = [];
  for (const [key, net] of pairLedger.entries()) {
    if (Math.abs(net) < 1) continue;
    const [minStr, maxStr] = key.split(':');
    const minId = Number(minStr);
    const maxId = Number(maxStr);
    if (net > 0) {
      transactions.push({ fromUserId: maxId, toUserId: minId, amountCents: Math.round(net) });
    } else {
      transactions.push({ fromUserId: minId, toUserId: maxId, amountCents: Math.round(-net) });
    }
  }

  transactions.sort((a, b) => b.amountCents - a.amountCents);
  return transactions;
}

/**
 * Full group balance + greedy settlement computation.
 */
function analyzeGroupBalances({ members, expenses, settlements, simplifyDebts = true }) {
  const memberStats = new Map();
  for (const m of members) {
    memberStats.set(Number(m.id), {
      userId: Number(m.id),
      name: m.name,
      email: m.email,
      avatarColor: m.avatar_color,
      paymentQrData: m.payment_qr_data || null,
      paymentHandle: m.payment_handle || '',
      paymentNote: m.payment_note || '',
      totalPaidCents: 0,
      totalOwedCents: 0,
      settlementsPaidCents: 0,
      settlementsReceivedCents: 0,
      netBalanceCents: 0,
    });
  }

  for (const exp of expenses) {
    for (const payer of exp.payers || []) {
      const st = memberStats.get(Number(payer.user_id));
      if (st) st.totalPaidCents += Number(payer.paid_cents);
    }
    for (const split of exp.splits || []) {
      const st = memberStats.get(Number(split.user_id));
      if (st) st.totalOwedCents += Number(split.owed_cents);
    }
  }

  for (const s of settlements) {
    const fromSt = memberStats.get(Number(s.from_user_id));
    const toSt = memberStats.get(Number(s.to_user_id));
    if (fromSt) fromSt.settlementsPaidCents += Number(s.amount_cents);
    if (toSt) toSt.settlementsReceivedCents += Number(s.amount_cents);
  }

  const netBalances = new Map();
  for (const [uid, st] of memberStats.entries()) {
    st.netBalanceCents =
      st.totalPaidCents - st.totalOwedCents + st.settlementsPaidCents - st.settlementsReceivedCents;
    netBalances.set(uid, st.netBalanceCents);
  }

  const greedyResult = computeGreedyTransactions(netBalances);
  const pairwiseTransactions = computePairwiseTransactions(expenses, settlements);

  const memberMap = new Map(Array.from(memberStats.entries()));
  const enrichTx = (tx) => {
    const from = memberMap.get(tx.fromUserId);
    const to = memberMap.get(tx.toUserId);
    return {
      fromUserId: tx.fromUserId,
      fromName: from ? from.name : `User ${tx.fromUserId}`,
      fromColor: from ? from.avatarColor : '#64748b',
      toUserId: tx.toUserId,
      toName: to ? to.name : `User ${tx.toUserId}`,
      toColor: to ? to.avatarColor : '#64748b',
      toPaymentQrData: to ? to.paymentQrData : null,
      toPaymentHandle: to ? to.paymentHandle : '',
      toPaymentNote: to ? to.paymentNote : '',
      amountCents: tx.amountCents,
    };
  };

  const greedyTransactions = greedyResult.transactions.map(enrichTx);
  const directTransactions = pairwiseTransactions.map(enrichTx);

  const activeTransactions = simplifyDebts ? greedyTransactions : directTransactions;
  const transactionsSaved = Math.max(0, directTransactions.length - greedyTransactions.length);
  const reductionPercent =
    directTransactions.length > 0
      ? Math.round((transactionsSaved / directTransactions.length) * 100)
      : 0;

  return {
    balances: Array.from(memberStats.values()),
    greedyTransactions,
    directTransactions,
    activeTransactions,
    greedySteps: greedyResult.steps.map((step) => ({
      ...step,
      fromName: memberMap.get(step.fromUserId)?.name || `User ${step.fromUserId}`,
      toName: memberMap.get(step.toUserId)?.name || `User ${step.toUserId}`,
    })),
    stats: {
      totalSpendCents: expenses.reduce((s, e) => s + Number(e.amount_cents), 0),
      expenseCount: expenses.length,
      settlementCount: settlements.length,
      greedyCount: greedyTransactions.length,
      directCount: directTransactions.length,
      transactionsSaved,
      reductionPercent,
      simplifyDebts,
    },
  };
}

module.exports = {
  computeGreedyTransactions,
  computePairwiseTransactions,
  analyzeGroupBalances,
};
