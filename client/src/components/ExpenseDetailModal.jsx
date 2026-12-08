import React, { useState } from 'react';
import { X, Edit3, Trash2, Repeat, MessageSquare, Send } from 'lucide-react';
import {
  apiRequest,
  formatMoney,
  formatDate,
  getCategoryMeta,
  SPLIT_TYPE_LABELS,
} from '../api/client';

export default function ExpenseDetailModal({
  group,
  expense,
  onClose,
  onEdit,
  onGroupUpdated,
}) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cat = getCategoryMeta(expense.category);

  async function handleDelete() {
    setBusy(true);
    setError('');
    try {
      const updated = await apiRequest(`/expenses/${expense.id}`, { method: 'DELETE' });
      onGroupUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function handleDuplicate() {
    setBusy(true);
    setError('');
    try {
      const updated = await apiRequest(`/expenses/${expense.id}/duplicate`, { method: 'POST' });
      onGroupUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    setError('');
    try {
      const updated = await apiRequest(`/expenses/${expense.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: comment }),
      });
      setComment('');
      onGroupUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ marginBottom: 4 }}>{expense.description}</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="badge badge-primary">{SPLIT_TYPE_LABELS[expense.split_type] || expense.split_type}</span>
              <span className="badge badge-muted">{cat.label}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {formatDate(expense.expense_date)}
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert-error">{error}</div>}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 16,
              borderRadius: 12,
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              marginBottom: 16,
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Total Expense Amount</div>
              <div style={{ fontSize: '1.7rem', fontWeight: 800 }}>
                {formatMoney(expense.amount_cents, group.currency)}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onEdit} disabled={busy}>
                <Edit3 size={14} /> Edit
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleDuplicate} disabled={busy}>
                <Repeat size={14} /> Log Again
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete} disabled={busy}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>

          {expense.notes && (
            <div style={{ marginBottom: 16, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              <strong>Note:</strong> {expense.notes}
            </div>
          )}

          <div className="grid-2" style={{ marginBottom: 16 }}>
            <div className="card" style={{ padding: 14 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: '0.92rem' }}>Paid By</h4>
              <div style={{ display: 'grid', gap: 8 }}>
                {expense.payers.map((p) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                    <span>{p.user_name}</span>
                    <strong className="text-emerald">{formatMoney(p.paid_cents, group.currency)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="card" style={{ padding: 14 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: '0.92rem' }}>Split Breakdown</h4>
              <div style={{ display: 'grid', gap: 8 }}>
                {expense.splits.map((s) => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                    <span>
                      {s.user_name}
                      {expense.split_type === 'percentage' && s.share_value != null && ` (${Number(s.share_value)}%)`}
                      {expense.split_type === 'shares' && s.share_value != null && ` (${Number(s.share_value)} sh)`}
                    </span>
                    <strong>{formatMoney(s.owed_cents, group.currency)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {expense.split_type === 'itemized' && expense.metadata?.items?.length > 0 && (
            <div className="card" style={{ padding: 14, marginBottom: 16 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: '0.92rem' }}>Itemized Line Items</h4>
              <div style={{ display: 'grid', gap: 6, fontSize: '0.86rem' }}>
                {expense.metadata.items.map((it, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{it.name}</span>
                    <strong>{formatMoney(Math.round(Number(it.amount) * 100), group.currency)}</strong>
                  </div>
                ))}
                {(expense.metadata.taxAmount > 0 || expense.metadata.tipAmount > 0) && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
                    <span>Tax &amp; Tip</span>
                    <span>
                      {formatMoney(
                        Math.round(((expense.metadata.taxAmount || 0) + (expense.metadata.tipAmount || 0)) * 100),
                        group.currency
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {expense.receipt_data && (
            <div style={{ marginBottom: 16 }}>
              <h4 style={{ margin: '0 0 8px', fontSize: '0.92rem' }}>Attached Receipt</h4>
              <img
                src={expense.receipt_data}
                alt="Expense receipt"
                style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 10, border: '1px solid var(--border)' }}
              />
            </div>
          )}

          <div>
            <h4 style={{ margin: '0 0 10px', fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: 7 }}>
              <MessageSquare size={15} /> Comments ({expense.comments?.length || 0})
            </h4>

            <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
              {(expense.comments || []).map((c) => (
                <div
                  key={c.id}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    fontSize: '0.86rem',
                  }}
                >
                  <strong>{c.user_name}:</strong> {c.body}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddComment} style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="Add a comment or question about this bill..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                <Send size={14} /> Post
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
