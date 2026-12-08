const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateSplits } = require('../server/utils/splitCalculator');

const members = new Set([1, 2, 3]);

test('equal split handles indivisible cents cleanly', () => {
  const res = calculateSplits(
    {
      splitType: 'equal',
      amount: 100,
      paidBy: 1,
      participants: [1, 2, 3],
    },
    members
  );
  assert.equal(res.amountCents, 10000);
  const sum = res.splits.reduce((s, x) => s + x.owedCents, 0);
  assert.equal(sum, 10000);
  assert.deepEqual(
    res.splits.map((s) => s.owedCents),
    [3334, 3333, 3333]
  );
});

test('exact split validates total match', () => {
  const res = calculateSplits(
    {
      splitType: 'exact',
      amount: 50,
      paidBy: 2,
      participants: [
        { userId: 1, amount: 15 },
        { userId: 2, amount: 25 },
        { userId: 3, amount: 10 },
      ],
    },
    members
  );
  assert.deepEqual(
    res.splits.map((s) => s.owedCents),
    [1500, 2500, 1000]
  );

  assert.throws(() =>
    calculateSplits(
      {
        splitType: 'exact',
        amount: 50,
        paidBy: 2,
        participants: [
          { userId: 1, amount: 10 },
          { userId: 2, amount: 20 },
        ],
      },
      members
    )
  );
});

test('percentage split allocates exact cents and enforces 100%', () => {
  const res = calculateSplits(
    {
      splitType: 'percentage',
      amount: 200,
      paidBy: 1,
      participants: [
        { userId: 1, percentage: 50 },
        { userId: 2, percentage: 30 },
        { userId: 3, percentage: 20 },
      ],
    },
    members
  );
  assert.deepEqual(
    res.splits.map((s) => s.owedCents),
    [10000, 6000, 4000]
  );

  assert.throws(() =>
    calculateSplits(
      {
        splitType: 'percentage',
        amount: 200,
        paidBy: 1,
        participants: [
          { userId: 1, percentage: 50 },
          { userId: 2, percentage: 40 },
        ],
      },
      members
    )
  );
});

test('shares split supports fractional weights', () => {
  const res = calculateSplits(
    {
      splitType: 'shares',
      amount: 350,
      paidBy: 1,
      participants: [
        { userId: 1, shares: 1.5 },
        { userId: 2, shares: 1 },
        { userId: 3, shares: 1 },
      ],
    },
    members
  );
  const sum = res.splits.reduce((s, x) => s + x.owedCents, 0);
  assert.equal(sum, 35000);
  assert.equal(res.splits[0].owedCents, 15000);
  assert.equal(res.splits[1].owedCents, 10000);
  assert.equal(res.splits[2].owedCents, 10000);
});

test('itemized split distributes line items + proportional tax/tip and multi-payer', () => {
  const res = calculateSplits(
    {
      splitType: 'itemized',
      amount: 110,
      payers: [
        { userId: 1, amount: 60 },
        { userId: 2, amount: 50 },
      ],
      items: [
        { name: 'Pizza', amount: 60, sharedBy: [1, 2] },
        { name: 'Pasta', amount: 40, sharedBy: [3] },
      ],
      taxAmount: 10,
      tipAmount: 0,
    },
    members
  );
  assert.equal(res.amountCents, 11000);
  assert.equal(res.payers.length, 2);
  const byUser = new Map(res.splits.map((s) => [s.userId, s.owedCents]));
  // User 1 & 2 each had 30 pre-tax (+10% tax = 33), User 3 had 40 pre-tax (+10% = 44)
  assert.equal(byUser.get(1), 3300);
  assert.equal(byUser.get(2), 3300);
  assert.equal(byUser.get(3), 4400);
});
