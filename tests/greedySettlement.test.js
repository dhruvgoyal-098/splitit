const test = require('node:test');
const assert = require('node:assert/strict');
const { computeGreedyTransactions, analyzeGroupBalances } = require('../server/utils/greedySettlement');

test('greedy cash flow minimization reduces circular and chain debts', () => {
  // Alice is owed 500, Bob is owed 500, Charlie owes 600, Dave owes 400
  const net = new Map([
    [1, 50000],
    [2, 50000],
    [3, -60000],
    [4, -40000],
  ]);

  const { transactions } = computeGreedyTransactions(net);
  assert.equal(transactions.length, 3);

  // Verify net effect settles everyone to 0
  const check = new Map(net);
  for (const tx of transactions) {
    check.set(tx.fromUserId, check.get(tx.fromUserId) + tx.amountCents);
    check.set(tx.toUserId, check.get(tx.toUserId) - tx.amountCents);
  }
  for (const bal of check.values()) {
    assert.equal(bal, 0);
  }
});

test('greedy algorithm reduces transaction count vs direct pairwise debts in cycle', () => {
  const members = [
    { id: 1, name: 'A', email: 'a@x.com', avatar_color: '#111' },
    { id: 2, name: 'B', email: 'b@x.com', avatar_color: '#222' },
    { id: 3, name: 'C', email: 'c@x.com', avatar_color: '#333' },
  ];

  // A paid 300 split A,B; B paid 300 split B,C; C paid 300 split C,A -> everyone net 0!
  // Wait: Pairwise has B->A 150, C->B 150, A->C 150 (3 transactions!)
  // Greedy sees net = [0, 0, 0] -> 0 transactions!
  const expenses = [
    {
      amount_cents: 30000,
      payers: [{ user_id: 1, paid_cents: 30000 }],
      splits: [
        { user_id: 1, owed_cents: 15000 },
        { user_id: 2, owed_cents: 15000 },
      ],
    },
    {
      amount_cents: 30000,
      payers: [{ user_id: 2, paid_cents: 30000 }],
      splits: [
        { user_id: 2, owed_cents: 15000 },
        { user_id: 3, owed_cents: 15000 },
      ],
    },
    {
      amount_cents: 30000,
      payers: [{ user_id: 3, paid_cents: 30000 }],
      splits: [
        { user_id: 3, owed_cents: 15000 },
        { user_id: 1, owed_cents: 15000 },
      ],
    },
  ];

  const analysis = analyzeGroupBalances({ members, expenses, settlements: [], simplifyDebts: true });
  assert.equal(analysis.directTransactions.length, 3);
  assert.equal(analysis.greedyTransactions.length, 0);
  assert.equal(analysis.stats.transactionsSaved, 3);
  assert.equal(analysis.stats.reductionPercent, 100);
});
