import React, { useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  QrCode,
  CheckCircle2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import { apiRequest, formatMoney, formatSignedMoney, formatDate } from '../api/client';

export default function SettlementPanel({
  details,
  currentUserId,
  onGroupUpdated,
  onOpenQrPay,
}) {
  const { group, members, settlements, analysis } = details;
  const { balances, activeTransactions, greedySteps, stats } = analysis;

  const otherMembers = members.filter((m) => Number(m.id) !== Number(currentUserId));
  const currentMember = members.find((m) => Number(m.id) === Number(currentUserId));

  const [showSteps, setShowSteps] = useState(false);
  const [fromUserId, setFromUserId] = useState(otherMembers[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI / QR');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggleSimplify() {
    setBusy(true);
    try {
      const updated = await apiRequest(`/groups/${group.id}`, {
        method: 'PUT',
        body: JSON.stringify({ simplifyDebts: !group.simplify_debts }),
      });
      onGroupUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickSettle(tx) {
    setBusy(true);
    setError('');
    try {
      const updated = await apiRequest(`/groups/${group.id}/settlements`, {
        method: 'POST',
        body: JSON.stringify({
          fromUserId: tx.fromUserId,
          toUserId: tx.toUserId,
          amount: Number((tx.amountCents / 100).toFixed(2)),
          paymentMethod: 'UPI / QR',
          note: group.simplify_debts ? 'Greedy simplified settlement' : 'Direct settlement',
        }),
      });
      onGroupUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSettle(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const updated = await apiRequest(`/groups/${group.id}/settlements`, {
        method: 'POST',
        body: JSON.stringify({
          fromUserId: Number(fromUserId || otherMembers[0]?.id),
          toUserId: currentUserId,
          amount: Number(amount),
          paymentMethod,
          note,
        }),
      });
      setAmount('');
      setNote('');
      onGroupUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSettlement(id) {
    setBusy(true);
    try {
      const updated = await apiRequest(`/settlements/${id}`, { method: 'DELETE' });
      onGroupUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {error && <div className="alert-error">{error}</div>}

      <div className="greedy-banner">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.05rem' }}>
              <Sparkles size={19} color="var(--primary)" />
              <span>Greedy Cash-Flow Minimization Algorithm</span>
              {stats.transactionsSaved > 0 && (
                <span className="badge badge-emerald">
                  {stats.transactionsSaved} fewer transfers ({stats.reductionPercent}% saved)
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: 5 }}>
              Direct pairwise debts: <strong>{stats.directCount} transactions</strong> → Greedy optimal plan:{' '}
              <strong>{stats.greedyCount} transactions</strong>.
              {group.simplify_debts
                ? ' Showing the minimum-transaction greedy plan.'
                : ' Showing unsimplified direct pairwise debts.'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Simplify Debts</span>
            <label className="switch">
              <input
                type="checkbox"
                checked={group.simplify_debts}
                onChange={toggleSimplify}
                disabled={busy}
              />
              <span className="slider" />
            </label>
          </div>
        </div>

        {greedySteps.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ paddingLeft: 0 }}
              onClick={() => setShowSteps(!showSteps)}
            >
              <Info size={14} />
              <span>How Greedy Algorithm Solved This</span>
              {showSteps ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showSteps && (
              <div
                style={{
                  marginTop: 8,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  fontSize: '0.83rem',
                  display: 'grid',
                  gap: 6,
                }}
              >
                {greedySteps.map((st) => (
                  <div key={st.step}>
                    <strong>Step {st.step}:</strong> Match largest debtor <strong>{st.fromName}</strong> with largest
                    creditor <strong>{st.toName}</strong> → transfer{' '}
                    <strong>{formatMoney(st.amountCents, group.currency)}</strong> (remaining debtor balance:{' '}
                    {formatMoney(st.debtorRemainingAfter, group.currency)}, remaining creditor:{' '}
                    {formatMoney(st.creditorRemainingAfter, group.currency)})
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 20 }}>
        <div className="card">
          <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', fontWeight: 700 }}>
            {group.simplify_debts ? 'Optimal Transfers to Settle Up' : 'Direct Pairwise Debts'} (
            {activeTransactions.length})
          </h3>

          {activeTransactions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--emerald)' }}>
              <CheckCircle2 size={36} style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700 }}>Everyone is completely settled up!</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {activeTransactions.map((tx, idx) => {
                const payeeMember = members.find((m) => m.id === tx.toUserId);
                return (
                  <div
                    key={`${tx.fromUserId}-${tx.toUserId}-${idx}`}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-2)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div className="avatar" style={{ background: tx.fromColor, width: 28, height: 28, fontSize: '0.75rem' }}>
                          {tx.fromName.slice(0, 1).toUpperCase()}
                        </div>
                        <strong>{tx.fromName}</strong>
                        <ArrowRight size={15} color="var(--text-muted)" />
                        <div className="avatar" style={{ background: tx.toColor, width: 28, height: 28, fontSize: '0.75rem' }}>
                          {tx.toName.slice(0, 1).toUpperCase()}
                        </div>
                        <strong>{tx.toName}</strong>
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--primary)' }}>
                        {formatMoney(tx.amountCents, group.currency)}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onOpenQrPay(payeeMember, tx.fromUserId, tx.amountCents)}
                      >
                        <QrCode size={14} />
                        <span>{tx.toPaymentQrData ? `View ${tx.toName.split(' ')[0]}'s QR & Pay` : 'Pay / View Handle'}</span>
                      </button>
                      {Number(tx.toUserId) === Number(currentUserId) ? (
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          disabled={busy}
                          onClick={() => handleQuickSettle(tx)}
                        >
                          <CheckCircle2 size={14} />
                          <span>Mark Received</span>
                        </button>
                      ) : (
                        <span className="badge badge-muted">
                          Only {tx.toName.split(' ')[0]} can mark received
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', fontWeight: 700 }}>Member Net Balances</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {balances.map((b) => (
              <div
                key={b.userId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="avatar" style={{ background: b.avatarColor }}>
                    {b.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                      {b.name} {b.userId === currentUserId ? '(You)' : ''}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      Paid {formatMoney(b.totalPaidCents, group.currency)} • Share{' '}
                      {formatMoney(b.totalOwedCents, group.currency)}
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: '0.96rem',
                    color:
                      b.netBalanceCents > 0
                        ? 'var(--emerald)'
                        : b.netBalanceCents < 0
                          ? 'var(--rose)'
                          : 'var(--text-muted)',
                  }}
                >
                  {b.netBalanceCents === 0 ? 'Settled' : formatSignedMoney(b.netBalanceCents, group.currency)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3 style={{ margin: '0 0 6px', fontSize: '1.02rem', fontWeight: 700 }}>
            Record Custom Payment Received
          </h3>
          <p style={{ margin: '0 0 14px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            You can only record payments received by yourself ({currentMember?.name || 'You'}).
          </p>
          {otherMembers.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Add another member to this group to record a received payment.
            </div>
          ) : (
            <form onSubmit={handleManualSettle}>
              <div className="grid-2">
                <div className="field">
                  <label>Received From (Payer)</label>
                  <select className="select" value={fromUserId} onChange={(e) => setFromUserId(e.target.value)}>
                    {otherMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>To (Receiver — You)</label>
                  <input
                    className="input"
                    value={`${currentMember?.name || 'You'} (You)`}
                    readOnly
                    disabled
                  />
                </div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label>Amount ({group.currency})</label>
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Payment Method</label>
                  <select className="select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    <option value="UPI / QR">UPI / QR</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card / Wallet">Card / Wallet</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Note (optional)</label>
                <input
                  className="input"
                  placeholder="e.g. Partial payment"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Record Payment to Me
              </button>
            </form>
          )}
        </div>

        <div className="card">
          <h3 style={{ margin: '0 0 14px', fontSize: '1.02rem', fontWeight: 700 }}>
            Recorded Settlements ({settlements.length})
          </h3>
          {settlements.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No settlements recorded yet. Receivers can click &ldquo;Mark Received&rdquo; or record custom payments received above.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {settlements.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      {s.from_name} paid {s.to_name}{' '}
                      <span className="text-emerald">{formatMoney(s.amount_cents, group.currency)}</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {s.payment_method} • {formatDate(s.settled_at)}
                      {s.note ? ` • ${s.note}` : ''}
                    </div>
                  </div>
                  {Number(s.to_user_id) === Number(currentUserId) && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleDeleteSettlement(s.id)}
                      title="Undo settlement"
                      disabled={busy}
                    >
                      <Trash2 size={15} color="var(--rose)" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
