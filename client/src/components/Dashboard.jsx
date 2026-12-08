import React from 'react';
import {
  Plus,
  QrCode,
  Sparkles,
  ArrowRight,
  Users,
  Receipt,
  Activity,
} from 'lucide-react';
import { formatMoney, formatSignedMoney, formatDate } from '../api/client';

export default function Dashboard({
  user,
  dashboard,
  onSelectGroup,
  onOpenCreateGroup,
  onOpenProfile,
}) {
  const { summary, groups, recentActivity } = dashboard;
  const currency = user.default_currency || 'INR';

  return (
    <div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800 }}>
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.94rem' }}>
            Overview across all your shared expense groups and greedy settlements.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onOpenProfile}>
            <QrCode size={16} />
            <span>{user.payment_qr_data ? 'My Payment QR' : 'Upload Payment QR'}</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenCreateGroup}>
            <Plus size={16} />
            <span>Create / Join Group</span>
          </button>
        </div>
      </div>

      {!user.payment_qr_data && (
        <div className="greedy-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <QrCode size={22} color="var(--primary)" />
            <div>
              <div style={{ fontWeight: 700 }}>Upload your Payment QR Code</div>
              <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Group members can scan your QR code directly whenever they owe you money.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenProfile}>
            Upload QR Now
          </button>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Overall Net Balance</div>
          <div
            className={`kpi-value ${
              summary.netBalanceCents > 0
                ? 'text-emerald'
                : summary.netBalanceCents < 0
                  ? 'text-rose'
                  : ''
            }`}
          >
            {formatSignedMoney(summary.netBalanceCents, currency)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            {summary.netBalanceCents > 0
              ? 'You are owed overall'
              : summary.netBalanceCents < 0
                ? 'You owe overall'
                : 'All settled up!'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Owed to You</div>
          <div className="kpi-value text-emerald">{formatMoney(summary.totalOwedToUserCents, currency)}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Across groups where you paid more
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">You Owe</div>
          <div className="kpi-value text-rose">{formatMoney(summary.totalUserOwesCents, currency)}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Settle quickly via member QR codes
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Active Groups</div>
          <div className="kpi-value">{summary.groupCount}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Greedy simplification enabled
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={18} color="var(--primary)" /> Your Groups
            </h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenCreateGroup}>
              + New / Join
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {groups.map((g) => (
              <div
                key={g.id}
                className="expense-row"
                onClick={() => onSelectGroup(g.id)}
                role="button"
                tabIndex={0}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '1rem' }}>{g.name}</span>
                    {g.transactionsSaved > 0 && (
                      <span className="badge badge-primary">
                        <Sparkles size={11} /> {g.transactionsSaved} tx saved
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <span>{g.memberCount} members</span>
                    <span>•</span>
                    <span>{g.expenseCount} expenses</span>
                    <span>•</span>
                    <span>Total {formatMoney(g.totalSpendCents, g.currency)}</span>
                    <span>•</span>
                    <span>{g.qrUploadedCount}/{g.memberCount} QRs</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.96rem',
                        color:
                          g.myNetBalanceCents > 0
                            ? 'var(--emerald)'
                            : g.myNetBalanceCents < 0
                              ? 'var(--rose)'
                              : 'var(--text-muted)',
                      }}
                    >
                      {g.myNetBalanceCents === 0 ? 'Settled' : formatSignedMoney(g.myNetBalanceCents, g.currency)}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      {g.myNetBalanceCents > 0 ? 'you get back' : g.myNetBalanceCents < 0 ? 'you owe' : 'even'}
                    </div>
                  </div>
                  <ArrowRight size={16} color="var(--text-muted)" />
                </div>
              </div>
            ))}

            {groups.length === 0 && (
              <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--text-muted)' }}>
                <Receipt size={32} style={{ opacity: 0.5, marginBottom: 8 }} />
                <div>You aren&apos;t in any groups yet. Create a group or join one with an invite code.</div>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 16px', fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={18} color="var(--emerald)" /> Recent Activity
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {recentActivity.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  paddingBottom: 12,
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <div
                  className="avatar"
                  style={{
                    background: item.avatar_color || '#6366f1',
                    width: 30,
                    height: 30,
                    fontSize: '0.75rem',
                  }}
                >
                  {(item.user_name || 'S').slice(0, 1).toUpperCase()}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '0.88rem', lineHeight: 1.4 }}>{item.summary}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {item.group_name} • {formatDate(item.created_at)}
                  </div>
                </div>
              </div>
            ))}

            {recentActivity.length === 0 && (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                No recent activity yet. Add an expense to get started!
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
