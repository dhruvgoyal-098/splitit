import React, { useState } from 'react';
import { X, QrCode, Copy, Check, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatMoney } from '../api/client';

export default function QrModal({
  group,
  payee,
  suggestedFromUserId,
  suggestedAmountCents,
  members,
  currentUserId,
  onClose,
  onGroupUpdated,
}) {
  const isReceiver = Number(payee.id) === Number(currentUserId);
  const [copied, setCopied] = useState(false);
  const [fromUserId, setFromUserId] = useState(
    suggestedFromUserId || members.find((m) => m.id !== payee.id)?.id || currentUserId
  );
  const [amount, setAmount] = useState(
    suggestedAmountCents ? (suggestedAmountCents / 100).toFixed(2) : ''
  );
  const [paymentMethod, setPaymentMethod] = useState('UPI / QR');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleCopy = async () => {
    if (!payee.payment_handle) return;
    await navigator.clipboard.writeText(payee.payment_handle);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  async function handleRecordPayment(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const updated = await apiRequest(`/groups/${group.id}/settlements`, {
        method: 'POST',
        body: JSON.stringify({
          fromUserId: Number(fromUserId),
          toUserId: payee.id,
          amount: Number(amount),
          paymentMethod,
          note,
        }),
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
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <QrCode size={18} color="var(--primary)" /> Pay {payee.name}
          </h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            {suggestedAmountCents > 0 && (
              <div style={{ marginBottom: 10 }}>
                <span className="badge badge-primary" style={{ fontSize: '0.88rem', padding: '5px 12px' }}>
                  Suggested Payment: {formatMoney(suggestedAmountCents, group.currency)}
                </span>
              </div>
            )}

            <div className="qr-large-box">
              {payee.payment_qr_data ? (
                <img src={payee.payment_qr_data} alt={`${payee.name}'s Payment QR`} />
              ) : (
                <div style={{ padding: '28px 12px', color: '#64748b', textAlign: 'center' }}>
                  <QrCode size={48} style={{ opacity: 0.4, marginBottom: 8 }} />
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                    {payee.name} hasn&apos;t uploaded a QR code yet
                  </div>
                  <div style={{ fontSize: '0.78rem', marginTop: 4 }}>
                    {payee.payment_handle
                      ? 'You can still pay using their handle below.'
                      : 'Ask them to upload their QR in Profile settings.'}
                  </div>
                </div>
              )}
            </div>

            {payee.payment_handle && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  borderRadius: 999,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  marginBottom: 8,
                }}
              >
                <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{payee.payment_handle}</span>
                <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '2px 6px' }} onClick={handleCopy}>
                  {copied ? <Check size={14} color="var(--emerald)" /> : <Copy size={14} />}
                </button>
              </div>
            )}

            {payee.payment_note && (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{payee.payment_note}</div>
            )}
          </div>

          {isReceiver ? (
            <div
              style={{
                padding: 16,
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <h4 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.95rem' }}>
                <CheckCircle2 size={16} color="var(--emerald)" /> Mark Payment Received (To You)
              </h4>

              {error && <div className="alert-error">{error}</div>}

              <form onSubmit={handleRecordPayment}>
                <div className="grid-2">
                  <div className="field">
                    <label>Received From (Payer)</label>
                    <select
                      className="select"
                      value={fromUserId}
                      onChange={(e) => setFromUserId(e.target.value)}
                    >
                      {members
                        .filter((m) => m.id !== payee.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="field">
                    <label>Amount ({group.currency})</label>
                    <input
                      className="input"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid-2">
                  <div className="field">
                    <label>Method</label>
                    <select
                      className="select"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="UPI / QR">UPI / QR Scan</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="Card / Wallet">Card / Wallet</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Note (optional)</label>
                    <input
                      className="input"
                      placeholder="Ref # or comment"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-emerald" style={{ width: '100%' }} disabled={saving}>
                  {saving ? 'Recording...' : 'Mark Received by Me'}
                </button>
              </form>
            </div>
          ) : (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                fontSize: '0.86rem',
                color: 'var(--text-muted)',
                textAlign: 'center',
              }}
            >
              Scan the QR or copy <strong>{payee.name}</strong>&apos;s payment handle to send money. Only{' '}
              <strong>{payee.name}</strong> (the receiver) can mark this payment as received.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
