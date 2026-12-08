/**
 * Expense Split & Multi-Payer Calculator
 * All monetary amounts are converted to integer cents/paise to eliminate floating-point drift.
 */

function toCents(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

/**
 * Largest-remainder (Hamilton) allocation so integer cents sum exactly to totalCents.
 */
function allocateByWeights(totalCents, items) {
  if (items.length === 0) {
    throw new Error('At least one participant is required');
  }
  const weightSum = items.reduce((acc, item) => acc + item.weight, 0);
  if (weightSum <= 0) {
    throw new Error('Total weight/shares/percentage must be greater than zero');
  }

  const rawAllocations = items.map((item, idx) => {
    const exact = (totalCents * item.weight) / weightSum;
    const floored = Math.floor(exact);
    return {
      idx,
      userId: item.userId,
      shareValue: item.shareValue ?? item.weight,
      cents: floored,
      remainder: exact - floored,
    };
  });

  let remaining = totalCents - rawAllocations.reduce((sum, a) => sum + a.cents, 0);
  const byRemainder = [...rawAllocations].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-9) {
      return b.remainder - a.remainder;
    }
    return a.idx - b.idx;
  });

  for (let i = 0; i < remaining; i += 1) {
    byRemainder[i % byRemainder.length].cents += 1;
  }

  return rawAllocations.map((a) => ({
    userId: a.userId,
    owedCents: a.cents,
    shareValue: a.shareValue,
  }));
}

/**
 * Validates and computes payers array summing to totalCents.
 */
function calculatePayers(totalCents, { paidBy, payers }, memberIdSet) {
  let normalizedPayers = [];

  if (Array.isArray(payers) && payers.length > 0) {
    const merged = new Map();
    for (const p of payers) {
      const uid = Number(p.userId);
      const paidCents = p.paidCents !== undefined ? Math.round(Number(p.paidCents)) : toCents(p.amount);
      if (!memberIdSet.has(uid)) {
        throw new Error(`Payer user ${uid} is not a member of this group`);
      }
      if (paidCents < 0) {
        throw new Error('Payer amount cannot be negative');
      }
      if (paidCents > 0) {
        merged.set(uid, (merged.get(uid) || 0) + paidCents);
      }
    }
    normalizedPayers = Array.from(merged.entries()).map(([userId, paidCents]) => ({ userId, paidCents }));
  } else if (paidBy !== undefined && paidBy !== null) {
    const uid = Number(paidBy);
    if (!memberIdSet.has(uid)) {
      throw new Error(`Payer user ${uid} is not a member of this group`);
    }
    normalizedPayers = [{ userId: uid, paidCents: totalCents }];
  } else {
    throw new Error('At least one payer is required');
  }

  if (normalizedPayers.length === 0) {
    throw new Error('At least one payer with positive amount is required');
  }

  const paidSum = normalizedPayers.reduce((sum, p) => sum + p.paidCents, 0);
  if (paidSum !== totalCents) {
    throw new Error(
      `Sum of payments (${(paidSum / 100).toFixed(2)}) must equal expense total (${(totalCents / 100).toFixed(2)})`
    );
  }

  return normalizedPayers;
}

/**
 * Computes normalized splits for any of the 5 split types:
 * - equal
 * - exact
 * - percentage
 * - shares
 * - itemized
 */
function calculateSplits(payload, memberIdSet) {
  const { splitType, amount, participants = [], items = [], taxAmount = 0, tipAmount = 0 } = payload;
  const validTypes = new Set(['equal', 'exact', 'percentage', 'shares', 'itemized']);
  if (!validTypes.has(splitType)) {
    throw new Error(`Unsupported split type: ${splitType}`);
  }

  let totalCents = amount !== undefined && amount !== null && amount !== '' ? toCents(amount) : 0;
  let computedSplits = [];
  const metadata = {};

  if (splitType === 'itemized') {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Itemized split requires at least one line item');
    }

    const userTotals = new Map();
    let itemsSumCents = 0;
    const normalizedItems = [];

    for (const item of items) {
      const name = String(item.name || '').trim() || 'Item';
      const itemCents = toCents(item.amount);
      if (itemCents <= 0) {
        throw new Error(`Item "${name}" must have a positive amount`);
      }
      const sharedBy = Array.from(new Set((item.sharedBy || []).map(Number))).filter(Boolean);
      if (sharedBy.length === 0) {
        throw new Error(`Item "${name}" must be assigned to at least one member`);
      }
      for (const uid of sharedBy) {
        if (!memberIdSet.has(uid)) {
          throw new Error(`User ${uid} in item "${name}" is not a group member`);
        }
      }

      itemsSumCents += itemCents;
      const itemAlloc = allocateByWeights(
        itemCents,
        sharedBy.map((uid) => ({ userId: uid, weight: 1, shareValue: 1 }))
      );
      for (const a of itemAlloc) {
        userTotals.set(a.userId, (userTotals.get(a.userId) || 0) + a.owedCents);
      }
      normalizedItems.push({
        name,
        amount: Number((itemCents / 100).toFixed(2)),
        sharedBy,
      });
    }

    const taxCents = taxAmount ? toCents(taxAmount) : 0;
    const tipCents = tipAmount ? toCents(tipAmount) : 0;
    if (taxCents < 0 || tipCents < 0) {
      throw new Error('Tax and tip cannot be negative');
    }

    const extraCents = taxCents + tipCents;
    const derivedTotal = itemsSumCents + extraCents;
    if (totalCents > 0 && totalCents !== derivedTotal) {
      throw new Error(
        `Items + tax/tip (${(derivedTotal / 100).toFixed(2)}) must equal expense total (${(totalCents / 100).toFixed(2)})`
      );
    }
    totalCents = derivedTotal;

    if (extraCents > 0) {
      const taxAlloc = allocateByWeights(
        extraCents,
        Array.from(userTotals.entries()).map(([userId, cents]) => ({
          userId,
          weight: cents,
          shareValue: cents,
        }))
      );
      for (const a of taxAlloc) {
        userTotals.set(a.userId, (userTotals.get(a.userId) || 0) + a.owedCents);
      }
    }

    computedSplits = Array.from(userTotals.entries()).map(([userId, owedCents]) => ({
      userId,
      owedCents,
      shareValue: Number(((owedCents / totalCents) * 100).toFixed(2)),
    }));
    metadata.items = normalizedItems;
    metadata.taxAmount = Number((taxCents / 100).toFixed(2));
    metadata.tipAmount = Number((tipCents / 100).toFixed(2));
  } else {
    if (totalCents <= 0) {
      throw new Error('Expense amount must be greater than zero');
    }
    if (!Array.isArray(participants) || participants.length === 0) {
      throw new Error('Select at least one participant to split with');
    }

    const seen = new Set();
    const cleanParticipants = participants.map((p) => {
      const uid = Number(p.userId !== undefined ? p.userId : p);
      if (!memberIdSet.has(uid)) {
        throw new Error(`Participant user ${uid} is not a member of this group`);
      }
      if (seen.has(uid)) {
        throw new Error('Duplicate participant in split');
      }
      seen.add(uid);
      return typeof p === 'object' ? p : { userId: uid };
    });

    if (splitType === 'equal') {
      computedSplits = allocateByWeights(
        totalCents,
        cleanParticipants.map((p) => ({
          userId: Number(p.userId),
          weight: 1,
          shareValue: Number((100 / cleanParticipants.length).toFixed(2)),
        }))
      );
    } else if (splitType === 'exact') {
      computedSplits = cleanParticipants.map((p) => {
        const owedCents = p.owedCents !== undefined ? Math.round(Number(p.owedCents)) : toCents(p.amount ?? 0);
        if (owedCents < 0) {
          throw new Error('Exact split amounts cannot be negative');
        }
        return {
          userId: Number(p.userId),
          owedCents,
          shareValue: Number((owedCents / 100).toFixed(2)),
        };
      });
      const exactSum = computedSplits.reduce((sum, s) => sum + s.owedCents, 0);
      if (exactSum !== totalCents) {
        throw new Error(
          `Exact splits (${(exactSum / 100).toFixed(2)}) must equal expense total (${(totalCents / 100).toFixed(2)})`
        );
      }
    } else if (splitType === 'percentage') {
      const pctItems = cleanParticipants.map((p) => {
        const pct = Number(p.percentage ?? p.shareValue ?? 0);
        if (!Number.isFinite(pct) || pct < 0) {
          throw new Error('Percentages must be non-negative numbers');
        }
        return {
          userId: Number(p.userId),
          weight: pct,
          shareValue: pct,
        };
      });
      const pctSum = pctItems.reduce((sum, i) => sum + i.weight, 0);
      if (Math.abs(pctSum - 100) > 0.05) {
        throw new Error(`Percentages must add up to 100% (currently ${pctSum.toFixed(2)}%)`);
      }
      computedSplits = allocateByWeights(totalCents, pctItems);
    } else if (splitType === 'shares') {
      const shareItems = cleanParticipants.map((p) => {
        const shares = Number(p.shares ?? p.shareValue ?? 0);
        if (!Number.isFinite(shares) || shares < 0) {
          throw new Error('Shares must be non-negative numbers');
        }
        return {
          userId: Number(p.userId),
          weight: shares,
          shareValue: shares,
        };
      });
      computedSplits = allocateByWeights(totalCents, shareItems);
    }
  }

  const payers = calculatePayers(totalCents, payload, memberIdSet);

  return {
    amountCents: totalCents,
    payers,
    splits: computedSplits,
    metadata,
  };
}

module.exports = {
  toCents,
  allocateByWeights,
  calculatePayers,
  calculateSplits,
};
