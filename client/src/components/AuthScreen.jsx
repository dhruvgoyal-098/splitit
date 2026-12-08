import React, { useState } from 'react';
import { Wallet, Sparkles, QrCode, PieChart, LogIn, UserPlus } from 'lucide-react';
import { apiRequest, setToken } from '../api/client';

const DEMO_ACCOUNTS = [
  { name: 'Alex Rivera', email: 'alex@splitit.app', color: '#6366f1' },
  { name: 'Priya Sharma', email: 'priya@splitit.app', color: '#10b981' },
  { name: 'Sam Chen', email: 'sam@splitit.app', color: '#f59e0b' },
  { name: 'Maya Patel', email: 'maya@splitit.app', color: '#ec4899' },
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('INR');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : { name, email, password, defaultCurrency };
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoEmail) {
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: 'demo1234' }),
      });
      setToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div>
          <div className="brand" style={{ color: '#fff' }}>
            <div className="brand-icon">
              <Wallet size={20} />
            </div>
            <span>Split-It</span>
          </div>
          <h1>Split expenses smarter. Settle in fewer transfers.</h1>
          <p style={{ opacity: 0.9, fontSize: '1.05rem', maxWidth: 480, lineHeight: 1.6 }}>
            Track shared trips, apartments, and dinners with 5 flexible split modes, Greedy cash-flow
            minimization, interactive Chart.js analytics, and shared group Payment QRs.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
                <Sparkles size={18} /> Greedy Debt Minimization
              </div>
              <div style={{ fontSize: '0.86rem', opacity: 0.85, marginTop: 4 }}>
                Automatically collapses tangled group debts into the minimum number of transfers.
              </div>
            </div>
            <div className="auth-feature">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
                <QrCode size={18} /> Group Payment QR Gallery
              </div>
              <div style={{ fontSize: '0.86rem', opacity: 0.85, marginTop: 4 }}>
                Upload your UPI / payment QR once and every group member can scan &amp; pay directly.
              </div>
            </div>
            <div className="auth-feature">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
                <PieChart size={18} /> 5 Split Modes + Chart.js Visuals
              </div>
              <div style={{ fontSize: '0.86rem', opacity: 0.85, marginTop: 4 }}>
                Equal, Exact, Percentage, Shares, and Itemized receipt splits with multi-payer support.
              </div>
            </div>
          </div>
        </div>
        <div style={{ fontSize: '0.82rem', opacity: 0.75 }}>
          Built with React, Node.js, Express, Chart.js &amp; PostgreSQL
        </div>
      </div>

      <div className="auth-form-panel">
        <div className="auth-card">
          <div className="brand" style={{ marginBottom: 18 }}>
            <div className="brand-icon">
              <Wallet size={18} />
            </div>
            <span>Split-It</span>
          </div>

          <div className="tabs" style={{ marginBottom: 18 }}>
            <button
              type="button"
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              <LogIn size={15} /> Sign In
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              <UserPlus size={15} /> Create Account
            </button>
          </div>

          {error && <div className="alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="field">
                <label>Full Name</label>
                <input
                  className="input"
                  placeholder="e.g. Jordan Taylor"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="field">
              <label>Email Address</label>
              <input
                className="input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Password</label>
              <input
                className="input"
                type="password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {mode === 'register' && (
              <div className="field">
                <label>Default Currency</label>
                <select
                  className="select"
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value)}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AUD">AUD (A$)</option>
                  <option value="CAD">CAD (C$)</option>
                  <option value="SGD">SGD (S$)</option>
                </select>
              </div>
            )}

            <button className="btn btn-primary" style={{ width: '100%', marginTop: 4 }} disabled={loading}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In to Split-It' : 'Create Free Account'}
            </button>
          </form>

          <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              Instant 1-Click Demo Accounts (Password: demo1234)
            </div>
            <div className="demo-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => handleDemoLogin(acc.email)}
                  disabled={loading}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: acc.color,
                      flexShrink: 0,
                    }}
                  />
                  <span>{acc.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
