import React, { useState, useMemo } from 'react';
import {
  Plus,
  Receipt,
  Sparkles,
  BarChart3,
  QrCode,
  Activity,
  Download,
  Search,
  Copy,
  Check,
  Repeat,
  Trash2,
} from 'lucide-react';
import {
  apiRequest,
  formatMoney,
  formatSignedMoney,
  formatDate,
  getCategoryMeta,
  EXPENSE_CATEGORIES,
  SPLIT_TYPE_LABELS,
} from '../api/client';
import SettlementPanel from './SettlementPanel';
import ChartsPanel from './ChartsPanel';
import MembersQrPanel from './MembersQrPanel';
import ExpenseModal from './ExpenseModal';
import ExpenseDetailModal from './ExpenseDetailModal';
import QrModal from './QrModal';

export default function GroupView({
  details,
  currentUserId,
  theme,
  onGroupUpdated,
  onGroupDeleted,
  onOpenProfile,
}) {
  const { group, members, expenses, activity, analysis } = details;
  const { stats, balances } = analysis;
  const myBalance = balances.find((b) => b.userId === currentUserId);

  const [activeTab, setActiveTab] = useState('expenses');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [filterSplit, setFilterSplit] = useState('all');

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [selectedExpenseId, setSelectedExpenseId] = useState(null);
  const [qrModalState, setQrModalState] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const selectedExpense = useMemo(
    () => expenses.find((e) => e.id === selectedExpenseId) || null,
    [expenses, selectedExpenseId]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenses.filter((e) => {
      if (filterCat !== 'all' && e.category !== filterCat) return false;
      if (filterSplit !== 'all' && e.split_type !== filterSplit) return false;
      if (q) {
        const inDesc = e.description.toLowerCase().includes(q);
        const inNotes = (e.notes || '').toLowerCase().includes(q);
        const inPayer = e.payers.some((p) => p.user_name.toLowerCase().includes(q));
        if (!inDesc && !inNotes && !inPayer) return false;
      }
      return true;
    });
  }, [expenses, searchTerm, filterCat, filterSplit]);

  async function handleCopyCode() {
    await navigator.clipboard.writeText(group.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  async function handleExportCsv() {
    const res = await apiRequest(`/groups/${group.id}/export`, { rawResponse: true });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `split-it-${group.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteGroup() {
    if (!window.confirm(`Delete group "${group.name}" and all its expenses? This cannot be undone.`)) {
      return;
    }
    await apiRequest(`/groups/${group.id}`, { method: 'DELETE' });
    onGroupDeleted(group.id);
  }

  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.7rem', fontWeight: 800 }}>{group.name}</h1>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyCode}>
              {copiedCode ? <Check size={13} color="var(--emerald)" /> : <Copy size={13} />}
              <span>Code: {group.invite_code}</span>
            </button>
          </div>
          {group.description && (
            <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
              {group.description}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            <Download size={15} /> Export CSV
          </button>
          {group.my_role === 'admin' && (
            <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteGroup}>
              <Trash2 size={15} /> Delete Group
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingExpense(null);
              setShowExpenseModal(true);
            }}
          >
            <Plus size={16} /> Add Expense
          </button>
        </div>
      </div>

      {/* Group KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Group Spend</div>
          <div className="kpi-value">{formatMoney(stats.totalSpendCents, group.currency)}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Across {stats.expenseCount} expense(s)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Your Net Position</div>
          <div
            className={`kpi-value ${
              (myBalance?.netBalanceCents || 0) > 0
                ? 'text-emerald'
                : (myBalance?.netBalanceCents || 0) < 0
                  ? 'text-rose'
                  : ''
            }`}
          >
            {myBalance?.netBalanceCents === 0
              ? 'Settled'
              : formatSignedMoney(myBalance?.netBalanceCents || 0, group.currency)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Paid {formatMoney(myBalance?.totalPaidCents || 0, group.currency)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Greedy Optimization</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>
            {stats.greedyCount} transfers
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            {stats.transactionsSaved > 0
              ? `Down from ${stats.directCount} direct debts (${stats.reductionPercent}% saved)`
              : `No redundant transfers (${stats.directCount} direct)`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Group Payment QRs</div>
          <div className="kpi-value">
            {members.filter((m) => Boolean(m.payment_qr_data)).length} / {members.length}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Members ready for QR pay
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'expenses' ? 'active' : ''}`}
          onClick={() => setActiveTab('expenses')}
        >
          <Receipt size={16} /> Expenses ({expenses.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'settle' ? 'active' : ''}`}
          onClick={() => setActiveTab('settle')}
        >
          <Sparkles size={16} /> Settle Up &amp; Greedy ({analysis.activeTransactions.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'charts' ? 'active' : ''}`}
          onClick={() => setActiveTab('charts')}
        >
          <BarChart3 size={16} /> Charts &amp; Analytics
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'members' ? 'active' : ''}`}
          onClick={() => setActiveTab('members')}
        >
          <QrCode size={16} /> Members &amp; Payment QRs ({members.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => setActiveTab('activity')}
        >
          <Activity size={16} /> Activity
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'expenses' && (
        <div>
          <div
            className="card"
            style={{
              padding: 14,
              marginBottom: 16,
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                placeholder="Search expenses, notes, or payer..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <select
              className="select"
              style={{ width: 'auto', minWidth: 160 }}
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              className="select"
              style={{ width: 'auto', minWidth: 160 }}
              value={filterSplit}
              onChange={(e) => setFilterSplit(e.target.value)}
            >
              <option value="all">All Split Types</option>
              {Object.entries(SPLIT_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredExpenses.map((exp) => {
              const cat = getCategoryMeta(exp.category);
              const myPaid = exp.payers
                .filter((p) => Number(p.user_id) === currentUserId)
                .reduce((s, p) => s + Number(p.paid_cents), 0);
              const myOwed = exp.splits
                .filter((sp) => Number(sp.user_id) === currentUserId)
                .reduce((s, sp) => s + Number(sp.owed_cents), 0);
              const myNet = myPaid - myOwed;

              return (
                <div
                  key={exp.id}
                  className="expense-row"
                  onClick={() => setSelectedExpenseId(exp.id)}
                  role="button"
                  tabIndex={0}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    <div className="cat-dot" style={{ background: cat.color }}>
                      {cat.label.slice(0, 1)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>{exp.description}</span>
                        <span className="badge badge-primary">
                          {SPLIT_TYPE_LABELS[exp.split_type] || exp.split_type}
                        </span>
                        {exp.payers.length > 1 && <span className="badge badge-amber">Multi-Payer</span>}
                        {exp.is_recurring && (
                          <span className="badge badge-muted">
                            <Repeat size={11} /> {exp.recurrence_interval}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        {formatDate(exp.expense_date)} • Paid by{' '}
                        {exp.payers.map((p) => `${p.user_name.split(' ')[0]} (${formatMoney(p.paid_cents, group.currency)})`).join(', ')}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                      {formatMoney(exp.amount_cents, group.currency)}
                    </div>
                    <div
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color:
                          myNet > 0 ? 'var(--emerald)' : myNet < 0 ? 'var(--rose)' : 'var(--text-muted)',
                      }}
                    >
                      {myNet > 0
                        ? `you lent ${formatMoney(myNet, group.currency)}`
                        : myNet < 0
                          ? `you owe ${formatMoney(Math.abs(myNet), group.currency)}`
                          : 'not involved / even'}
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredExpenses.length === 0 && (
              <div className="card" style={{ textAlign: 'center', padding: '38px 16px', color: 'var(--text-muted)' }}>
                <Receipt size={34} style={{ opacity: 0.45, marginBottom: 8 }} />
                <div>No matching expenses found. Click &ldquo;Add Expense&rdquo; to log one!</div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'settle' && (
        <SettlementPanel
          details={details}
          currentUserId={currentUserId}
          onGroupUpdated={onGroupUpdated}
          onOpenQrPay={(payee, fromUid, amountCents) =>
            setQrModalState({ payee, suggestedFromUserId: fromUid, suggestedAmountCents: amountCents })
          }
        />
      )}

      {activeTab === 'charts' && <ChartsPanel details={details} theme={theme} />}

      {activeTab === 'members' && (
        <MembersQrPanel
          details={details}
          currentUserId={currentUserId}
          onGroupUpdated={onGroupUpdated}
          onOpenProfile={onOpenProfile}
          onOpenQrPay={(payee, fromUid, amountCents) =>
            setQrModalState({ payee, suggestedFromUserId: fromUid, suggestedAmountCents: amountCents })
          }
        />
      )}

      {activeTab === 'activity' && (
        <div className="card">
          <h3 style={{ margin: '0 0 14px', fontSize: '1.05rem', fontWeight: 700 }}>Group Activity Log</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {activity.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  paddingBottom: 10,
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <div className="avatar" style={{ background: item.avatar_color || '#6366f1' }}>
                  {(item.user_name || 'S').slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: '0.9rem' }}>{item.summary}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {formatDate(item.created_at)}
                  </div>
                </div>
              </div>
            ))}
            {activity.length === 0 && (
              <div style={{ color: 'var(--text-muted)' }}>No activity logged yet.</div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {showExpenseModal && (
        <ExpenseModal
          group={group}
          members={members}
          currentUserId={currentUserId}
          existingExpense={editingExpense}
          onClose={() => {
            setShowExpenseModal(false);
            setEditingExpense(null);
          }}
          onGroupUpdated={onGroupUpdated}
        />
      )}

      {selectedExpense && (
        <ExpenseDetailModal
          group={group}
          expense={selectedExpense}
          onClose={() => setSelectedExpenseId(null)}
          onEdit={() => {
            setEditingExpense(selectedExpense);
            setSelectedExpenseId(null);
            setShowExpenseModal(true);
          }}
          onGroupUpdated={onGroupUpdated}
        />
      )}

      {qrModalState && (
        <QrModal
          group={group}
          payee={qrModalState.payee}
          suggestedFromUserId={qrModalState.suggestedFromUserId}
          suggestedAmountCents={qrModalState.suggestedAmountCents}
          members={members}
          currentUserId={currentUserId}
          onClose={() => setQrModalState(null)}
          onGroupUpdated={onGroupUpdated}
        />
      )}
    </div>
  );
}
