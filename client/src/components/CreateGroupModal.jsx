import React, { useState } from 'react';
import { X, Users, KeyRound } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function CreateGroupModal({ defaultCurrency = 'INR', onClose, onGroupReady }) {
  const [tab, setTab] = useState('create');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('trip');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/groups', {
        method: 'POST',
        body: JSON.stringify({ name, description, category, currency, simplifyDebts }),
      });
      onGroupReady(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/groups/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      });
      onGroupReady(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Create or Join a Group</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${tab === 'create' ? 'active' : ''}`}
              onClick={() => {
                setTab('create');
                setError('');
              }}
            >
              <Users size={15} /> Create Group
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'join' ? 'active' : ''}`}
              onClick={() => {
                setTab('join');
                setError('');
              }}
            >
              <KeyRound size={15} /> Join with Code
            </button>
          </div>

          {error && <div className="alert-error">{error}</div>}

          {tab === 'create' ? (
            <form id="create-group-form" onSubmit={handleCreate}>
              <div className="field">
                <label>Group Name</label>
                <input
                  className="input"
                  placeholder="e.g. Manali Road Trip, Flat 302, Office Lunch"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label>Description (optional)</label>
                <textarea
                  className="textarea"
                  placeholder="What is this group for?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>Group Type</label>
                  <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="trip">Trip / Vacation</option>
                    <option value="home">Home / Apartment</option>
                    <option value="couple">Couple</option>
                    <option value="event">Event / Party</option>
                    <option value="general">Other / General</option>
                  </select>
                </div>

                <div className="field">
                  <label>Currency</label>
                  <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="AUD">AUD (A$)</option>
                    <option value="CAD">CAD (C$)</option>
                    <option value="SGD">SGD (S$)</option>
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Greedy Debt Simplification</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Minimize the number of transfers needed to settle balances
                  </div>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={simplifyDebts}
                    onChange={(e) => setSimplifyDebts(e.target.checked)}
                  />
                  <span className="slider" />
                </label>
              </div>
            </form>
          ) : (
            <form id="join-group-form" onSubmit={handleJoin}>
              <div className="field">
                <label>Group Invite Code</label>
                <input
                  className="input"
                  placeholder="e.g. GOA2026X"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Ask a group member for their 8-character invite code. Try demo code{' '}
                <strong>GOA2026X</strong> or <strong>APT4B999</strong> if you created a new account!
              </p>
            </form>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form={tab === 'create' ? 'create-group-form' : 'join-group-form'}
            className="btn btn-primary"
            disabled={loading}
          >
            {loading ? 'Working...' : tab === 'create' ? 'Create Group' : 'Join Group'}
          </button>
        </div>
      </div>
    </div>
  );
}
