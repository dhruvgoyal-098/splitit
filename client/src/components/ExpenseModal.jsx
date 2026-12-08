import React, { useState, useMemo } from 'react';
import { X, Plus, Trash2, Upload, Repeat } from 'lucide-react';
import {
  apiRequest,
  EXPENSE_CATEGORIES,
  SPLIT_TYPE_LABELS,
  formatMoney,
  readFileAsDataUrl,
} from '../api/client';

export default function ExpenseModal({
  group,
  members,
  currentUserId,
  existingExpense = null,
  onClose,
  onGroupUpdated,
}) {
  const isEdit = Boolean(existingExpense);

  const [description, setDescription] = useState(existingExpense?.description || '');
  const [amount, setAmount] = useState(
    existingExpense ? (existingExpense.amount_cents / 100).toFixed(2) : ''
  );
  const [category, setCategory] = useState(existingExpense?.category || 'food');
  const [expenseDate, setExpenseDate] = useState(() => {
    if (!existingExpense?.expense_date) return new Date().toISOString().slice(0, 10);
    return String(existingExpense.expense_date).slice(0, 10);
  });
  const [notes, setNotes] = useState(existingExpense?.notes || '');
  const [isRecurring, setIsRecurring] = useState(Boolean(existingExpense?.is_recurring));
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    existingExpense?.recurrence_interval || 'monthly'
  );
  const [receiptData, setReceiptData] = useState(existingExpense?.receipt_data || null);

  // Payers state
  const initialMultiPayer = existingExpense && existingExpense.payers.length > 1;
  const [multiPayer, setMultiPayer] = useState(Boolean(initialMultiPayer));
  const [paidBy, setPaidBy] = useState(
    existingExpense?.payers?.[0]?.user_id || currentUserId
  );
  const [payerAmounts, setPayerAmounts] = useState(() => {
    const map = {};
    for (const m of members) map[m.id] = '';
    if (existingExpense) {
      for (const p of existingExpense.payers) {
        map[p.user_id] = (p.paid_cents / 100).toFixed(2);
      }
    }
    return map;
  });

  // Split type state
  const [splitType, setSplitType] = useState(existingExpense?.split_type || 'equal');

  const [selectedIds, setSelectedIds] = useState(() => {
    if (existingExpense) {
      return existingExpense.splits.filter((s) => s.owed_cents > 0).map((s) => Number(s.user_id));
    }
    return members.map((m) => Number(m.id));
  });

  const [exactAmounts, setExactAmounts] = useState(() => {
    const map = {};
    for (const m of members) map[m.id] = '';
    if (existingExpense?.split_type === 'exact') {
      for (const s of existingExpense.splits) {
        map[s.user_id] = (s.owed_cents / 100).toFixed(2);
      }
    }
    return map;
  });

  const [percentages, setPercentages] = useState(() => {
    const map = {};
    const evenPct = members.length ? (100 / members.length).toFixed(2) : '0';
    for (const m of members) map[m.id] = evenPct;
    if (existingExpense?.split_type === 'percentage') {
      for (const m of members) map[m.id] = '0';
      for (const s of existingExpense.splits) {
        map[s.user_id] = String(Number(s.share_value ?? 0));
      }
    }
    return map;
  });

  const [shares, setShares] = useState(() => {
    const map = {};
    for (const m of members) map[m.id] = '1';
    if (existingExpense?.split_type === 'shares') {
      for (const m of members) map[m.id] = '0';
      for (const s of existingExpense.splits) {
        map[s.user_id] = String(Number(s.share_value ?? 0));
      }
    }
    return map;
  });

  const [items, setItems] = useState(() => {
    if (existingExpense?.split_type === 'itemized' && existingExpense.metadata?.items?.length) {
      return existingExpense.metadata.items.map((it) => ({
        name: it.name,
        amount: String(it.amount),
        sharedBy: it.sharedBy.map(Number),
      }));
    }
    return [
      {
        name: 'Item 1',
        amount: '',
        sharedBy: members.map((m) => Number(m.id)),
      },
    ];
  });
  const [taxAmount, setTaxAmount] = useState(
    existingExpense?.metadata?.taxAmount ? String(existingExpense.metadata.taxAmount) : ''
  );
  const [tipAmount, setTipAmount] = useState(
    existingExpense?.metadata?.tipAmount ? String(existingExpense.metadata.tipAmount) : ''
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Derived itemized total
  const itemizedTotal = useMemo(() => {
    const itemsSum = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
    return itemsSum + (Number(taxAmount) || 0) + (Number(tipAmount) || 0);
  }, [items, taxAmount, tipAmount]);

  const effectiveAmount = splitType === 'itemized' ? itemizedTotal : Number(amount) || 0;

  // Live preview calculations
  const exactSum = useMemo(
    () => members.reduce((s, m) => s + (Number(exactAmounts[m.id]) || 0), 0),
    [members, exactAmounts]
  );

  const pctSum = useMemo(
    () => members.reduce((s, m) => s + (Number(percentages[m.id]) || 0), 0),
    [members, percentages]
  );

  const totalShares = useMemo(
    () => members.reduce((s, m) => s + Math.max(0, Number(shares[m.id]) || 0), 0),
    [members, shares]
  );

  const multiPayerSum = useMemo(
    () => members.reduce((s, m) => s + (Number(payerAmounts[m.id]) || 0), 0),
    [members, payerAmounts]
  );

  function toggleEqualMember(uid) {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  function addItemRow() {
    setItems((prev) => [
      ...prev,
      { name: `Item ${prev.length + 1}`, amount: '', sharedBy: members.map((m) => Number(m.id)) },
    ]);
  }

  function updateItem(idx, patch) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function toggleItemMember(idx, uid) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const has = it.sharedBy.includes(uid);
        return {
          ...it,
          sharedBy: has ? it.sharedBy.filter((x) => x !== uid) : [...it.sharedBy, uid],
        };
      })
    );
  }

  function removeItemRow(idx) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleReceiptUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 1_800_000) {
      setError('Receipt must be an image under 1.8 MB');
      return;
    }
    const url = await readFileAsDataUrl(file);
    setReceiptData(url);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const payload = {
      description,
      amount: effectiveAmount,
      category,
      splitType,
      expenseDate,
      notes,
      isRecurring,
      recurrenceInterval: isRecurring ? recurrenceInterval : null,
      receiptData,
    };

    if (multiPayer) {
      payload.payers = members
        .map((m) => ({ userId: m.id, amount: Number(payerAmounts[m.id]) || 0 }))
        .filter((p) => p.amount > 0);
    } else {
      payload.paidBy = Number(paidBy);
    }

    if (splitType === 'equal') {
      payload.participants = selectedIds;
    } else if (splitType === 'exact') {
      payload.participants = members
        .map((m) => ({ userId: m.id, amount: Number(exactAmounts[m.id]) || 0 }))
        .filter((p) => p.amount > 0);
    } else if (splitType === 'percentage') {
      payload.participants = members
        .map((m) => ({ userId: m.id, percentage: Number(percentages[m.id]) || 0 }))
        .filter((p) => p.percentage > 0);
    } else if (splitType === 'shares') {
      payload.participants = members
        .map((m) => ({ userId: m.id, shares: Number(shares[m.id]) || 0 }))
        .filter((p) => p.shares > 0);
    } else if (splitType === 'itemized') {
      payload.items = items.map((it) => ({
        name: it.name,
        amount: Number(it.amount) || 0,
        sharedBy: it.sharedBy,
      }));
      payload.taxAmount = Number(taxAmount) || 0;
      payload.tipAmount = Number(tipAmount) || 0;
    }

    setSaving(true);
    try {
      const updated = isEdit
        ? await apiRequest(`/expenses/${existingExpense.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest(`/groups/${group.id}/expenses`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      onGroupUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{isEdit ? 'Edit Expense' : 'Add New Expense'}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert-error">{error}</div>}

          <form id="expense-form" onSubmit={handleSubmit}>
            <div className="grid-2">
              <div className="field">
                <label>Description</label>
                <input
                  className="input"
                  placeholder="e.g. Dinner at Thalassa, Flight tickets, Electricity bill"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label>
                  Total Amount ({group.currency})
                  {splitType === 'itemized' && ' (auto-calculated from items)'}
                </label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={splitType === 'itemized' ? itemizedTotal.toFixed(2) : amount}
                  onChange={(e) => setAmount(e.target.value)}
                  readOnly={splitType === 'itemized'}
                  required
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label>Category</label>
                <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Date</label>
                <input
                  className="input"
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Payer Section */}
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <strong style={{ fontSize: '0.9rem' }}>Who Paid?</strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setMultiPayer(!multiPayer)}
                >
                  {multiPayer ? 'Switch to Single Payer' : 'Split Payment (Multiple Payers)'}
                </button>
              </div>

              {!multiPayer ? (
                <select className="select" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.id === currentUserId ? '(You)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {members.map((m) => (
                    <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{m.name}</span>
                      <input
                        className="input"
                        style={{ maxWidth: 140 }}
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={payerAmounts[m.id] ?? ''}
                        onChange={(e) =>
                          setPayerAmounts((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                      />
                    </div>
                  ))}
                  <div style={{ fontSize: '0.8rem', color: Math.abs(multiPayerSum - effectiveAmount) < 0.02 ? 'var(--emerald)' : 'var(--rose)', fontWeight: 600 }}>
                    Paid sum: {multiPayerSum.toFixed(2)} / {effectiveAmount.toFixed(2)} {group.currency}
                  </div>
                </div>
              )}
            </div>

            {/* Split Type Selector */}
            <div className="field">
              <label>Split Method</label>
              <div className="pill-group">
                {Object.entries(SPLIT_TYPE_LABELS).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`pill-btn ${splitType === key ? 'active' : ''}`}
                    onClick={() => setSplitType(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Split Body */}
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                marginBottom: 16,
              }}
            >
              {splitType === 'equal' && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                    Select members sharing this expense equally:
                  </div>
                  {members.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    const perPerson =
                      checked && selectedIds.length > 0 && effectiveAmount > 0
                        ? (effectiveAmount / selectedIds.length) * 100
                        : 0;
                    return (
                      <label
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEqualMember(m.id)}
                          />
                          {m.name}
                        </span>
                        <span style={{ fontWeight: 700, color: checked ? 'var(--primary)' : 'var(--text-muted)' }}>
                          {formatMoney(perPerson, group.currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {splitType === 'exact' && (
                <div style={{ display: 'grid', gap: 8 }}>
                  {members.map((m) => (
                    <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.name}</span>
                      <input
                        className="input"
                        style={{ maxWidth: 150 }}
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={exactAmounts[m.id] ?? ''}
                        onChange={(e) =>
                          setExactAmounts((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                      />
                    </div>
                  ))}
                  <div
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: Math.abs(exactSum - effectiveAmount) < 0.02 ? 'var(--emerald)' : 'var(--rose)',
                    }}
                  >
                    Allocated: {exactSum.toFixed(2)} / {effectiveAmount.toFixed(2)} {group.currency} (Remaining:{' '}
                    {(effectiveAmount - exactSum).toFixed(2)})
                  </div>
                </div>
              )}

              {splitType === 'percentage' && (
                <div style={{ display: 'grid', gap: 8 }}>
                  {members.map((m) => {
                    const pct = Number(percentages[m.id]) || 0;
                    const estCents = Math.round(effectiveAmount * pct);
                    return (
                      <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {formatMoney(estCents, group.currency)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            className="input"
                            style={{ maxWidth: 110 }}
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={percentages[m.id] ?? ''}
                            onChange={(e) =>
                              setPercentages((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                          />
                          <span style={{ fontWeight: 700 }}>%</span>
                        </div>
                      </div>
                    );
                  })}
                  <div
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: Math.abs(pctSum - 100) <= 0.05 ? 'var(--emerald)' : 'var(--rose)',
                    }}
                  >
                    Total: {pctSum.toFixed(2)}% / 100.00%
                  </div>
                </div>
              )}

              {splitType === 'shares' && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Enter share weights (e.g. 1, 2, 1.5). Useful when someone orders double or couples share!
                  </div>
                  {members.map((m) => {
                    const sh = Math.max(0, Number(shares[m.id]) || 0);
                    const estCents =
                      totalShares > 0 ? Math.round((effectiveAmount * 100 * sh) / totalShares) : 0;
                    return (
                      <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            ≈ {formatMoney(estCents, group.currency)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            className="input"
                            style={{ maxWidth: 100 }}
                            type="number"
                            step="0.5"
                            min="0"
                            value={shares[m.id] ?? ''}
                            onChange={(e) =>
                              setShares((prev) => ({ ...prev, [m.id]: e.target.value }))
                            }
                          />
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>shares</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {splitType === 'itemized' && (
                <div style={{ display: 'grid', gap: 12 }}>
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                        <input
                          className="input"
                          placeholder="Item name (e.g. Pizza)"
                          value={item.name}
                          onChange={(e) => updateItem(idx, { name: e.target.value })}
                          required
                        />
                        <input
                          className="input"
                          style={{ maxWidth: 130 }}
                          type="number"
                          step="0.01"
                          min="0.01"
                          placeholder="Amount"
                          value={item.amount}
                          onChange={(e) => updateItem(idx, { amount: e.target.value })}
                          required
                        />
                        {items.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => removeItemRow(idx)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {members.map((m) => {
                          const active = item.sharedBy.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              className={`pill-btn ${active ? 'active' : ''}`}
                              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                              onClick={() => toggleItemMember(idx, m.id)}
                            >
                              {m.name.split(' ')[0]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <button type="button" className="btn btn-secondary btn-sm" onClick={addItemRow}>
                    <Plus size={14} /> Add Line Item
                  </button>

                  <div className="grid-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Tax ({group.currency}) — split proportionally</label>
                      <input
                        className="input"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={taxAmount}
                        onChange={(e) => setTaxAmount(e.target.value)}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Tip / Service ({group.currency}) — split proportionally</label>
                      <input
                        className="input"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={tipAmount}
                        onChange={(e) => setTipAmount(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid-2">
              <div className="field">
                <label>Notes (optional)</label>
                <input
                  className="input"
                  placeholder="Any helpful context..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="field">
                <label>Receipt Photo (optional)</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {receiptData ? 'Replace Receipt' : 'Attach Receipt'}
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleReceiptUpload} />
                  </label>
                  {receiptData && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setReceiptData(null)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                />
                <Repeat size={15} color="var(--primary)" /> Recurring expense (allows 1-click re-logging)
              </label>
              {isRecurring && (
                <select
                  className="select"
                  style={{ maxWidth: 140 }}
                  value={recurrenceInterval}
                  onChange={(e) => setRecurrenceInterval(e.target.value)}
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              )}
            </div>
          </form>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="expense-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Expense'}
          </button>
        </div>
      </div>
    </div>
  );
}
