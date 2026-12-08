import React, { useState } from 'react';
import { QrCode, UserPlus, Copy, Check, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function MembersQrPanel({
  details,
  currentUserId,
  onGroupUpdated,
  onOpenQrPay,
  onOpenProfile,
}) {
  const { group, members, analysis } = details;
  const [email, setEmail] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedHandleId, setCopiedHandleId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleAddMember(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const updated = await apiRequest(`/groups/${group.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setEmail('');
      onGroupUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveMember(userId) {
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest(`/groups/${group.id}/members/${userId}`, {
        method: 'DELETE',
      });
      if (!res.left) {
        onGroupUpdated(res);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyInviteCode() {
    await navigator.clipboard.writeText(group.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  async function copyHandle(member) {
    if (!member.payment_handle) return;
    await navigator.clipboard.writeText(member.payment_handle);
    setCopiedHandleId(member.id);
    setTimeout(() => setCopiedHandleId(null), 1800);
  }

  return (
    <div>
      {error && <div className="alert-error">{error}</div>}

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <h3 style={{ margin: '0 0 10px', fontSize: '1.02rem', fontWeight: 700 }}>
            Add Member by Email
          </h3>
          <form onSubmit={handleAddMember} style={{ display: 'flex', gap: 10 }}>
            <input
              className="input"
              type="email"
              placeholder="friend@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <UserPlus size={15} /> Add
            </button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ margin: '0 0 10px', fontSize: '1.02rem', fontWeight: 700 }}>
            Invite via Group Code
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--primary)' }}>
                {group.invite_code}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Anyone signed in to Split-It can join using this code
              </div>
            </div>
            <button type="button" className="btn btn-secondary" onClick={copyInviteCode}>
              {copiedCode ? <Check size={15} color="var(--emerald)" /> : <Copy size={15} />}
              <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>
          Group Members &amp; Payment QRs ({members.length})
        </h3>
        <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 2 }}>
          Every member&apos;s uploaded Payment QR is visible here so anyone in the group can scan &amp; pay effortlessly.
        </div>
      </div>

      <div className="grid-3">
        {members.map((m) => {
          const isMe = m.id === currentUserId;
          const bal = analysis.balances.find((b) => b.userId === m.id);
          const canRemove =
            (group.my_role === 'admin' && !isMe) || (isMe && members.length > 1);

          return (
            <div key={m.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div className="avatar" style={{ background: m.avatar_color }}>
                    {m.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.name} {isMe && '(You)'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.email}
                    </div>
                  </div>
                </div>
                <span className={`badge ${m.role === 'admin' ? 'badge-primary' : 'badge-muted'}`}>
                  {m.role}
                </span>
              </div>

              <div
                className="qr-preview-box"
                style={{ cursor: m.payment_qr_data ? 'pointer' : 'default' }}
                onClick={() => m.payment_qr_data && onOpenQrPay(m, currentUserId, null)}
                title={m.payment_qr_data ? 'Click to enlarge & pay' : undefined}
              >
                {m.payment_qr_data ? (
                  <img src={m.payment_qr_data} alt={`${m.name}'s QR`} />
                ) : (
                  <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
                    <QrCode size={36} style={{ opacity: 0.35, marginBottom: 6 }} />
                    <div>No QR uploaded</div>
                  </div>
                )}
              </div>

              {m.payment_handle && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: 'var(--surface-2)',
                    fontSize: '0.8rem',
                  }}
                >
                  <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {m.payment_handle}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px' }}
                    onClick={() => copyHandle(m)}
                  >
                    {copiedHandleId === m.id ? <Check size={13} color="var(--emerald)" /> : <Copy size={13} />}
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                {isMe ? (
                  <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={onOpenProfile}>
                    <Upload size={14} /> {m.payment_qr_data ? 'Update My QR' : 'Upload My QR'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => onOpenQrPay(m, currentUserId, null)}
                  >
                    <QrCode size={14} /> Pay {m.name.split(' ')[0]}
                  </button>
                )}

                {canRemove && bal && bal.netBalanceCents === 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleRemoveMember(m.id)}
                    title={isMe ? 'Leave group' : 'Remove member'}
                  >
                    <Trash2 size={14} color="var(--rose)" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
