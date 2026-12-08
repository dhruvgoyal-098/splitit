import React, { useState } from 'react';
import { X, Upload, Trash2, QrCode, Lock, Check } from 'lucide-react';
import { apiRequest, readFileAsDataUrl } from '../api/client';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#ef4444', '#14b8a6'];

export default function ProfileModal({ user, onClose, onUserUpdated }) {
  const [name, setName] = useState(user.name || '');
  const [defaultCurrency, setDefaultCurrency] = useState(user.default_currency || 'INR');
  const [avatarColor, setAvatarColor] = useState(user.avatar_color || '#6366f1');
  const [paymentHandle, setPaymentHandle] = useState(user.payment_handle || '');
  const [paymentNote, setPaymentNote] = useState(user.payment_note || '');
  const [paymentQrData, setPaymentQrData] = useState(user.payment_qr_data || null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleQrFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, SVG, or WebP QR code image.');
      return;
    }
    if (file.size > 1_800_000) {
      setError('Image is too large. Please upload a QR image under 1.8 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPaymentQrData(dataUrl);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const data = await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          defaultCurrency,
          avatarColor,
          paymentHandle,
          paymentNote,
          paymentQrData,
        }),
      });
      onUserUpdated(data.user);
      setSuccess('Profile & Payment QR saved! All group members can now view your QR to pay you.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await apiRequest('/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setSuccess('Password changed successfully.');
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
          <h3>Profile &amp; Payment QR Settings</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert-error">{error}</div>}
          {success && <div className="alert-success">{success}</div>}

          <form onSubmit={handleSaveProfile}>
            <div className="grid-2">
              <div>
                <h4 style={{ margin: '0 0 12px' }}>Account Details</h4>
                <div className="field">
                  <label>Display Name</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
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

                <div className="field">
                  <label>Avatar Color</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatarColor(c)}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          background: c,
                          border: avatarColor === c ? '3px solid var(--text)' : '2px solid transparent',
                          cursor: 'pointer',
                          display: 'grid',
                          placeItems: 'center',
                          color: '#fff',
                        }}
                      >
                        {avatarColor === c && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label>UPI ID / Venmo / PayPal Handle</label>
                  <input
                    className="input"
                    placeholder="e.g. alex@okaxis or @alex-pay"
                    value={paymentHandle}
                    onChange={(e) => setPaymentHandle(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>Payment Note (visible to payers)</label>
                  <input
                    className="input"
                    placeholder="e.g. GPay / PhonePe preferred"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <h4 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <QrCode size={17} color="var(--primary)" /> Payment QR Code
                </h4>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 0 }}>
                  Upload your UPI, GPay, PhonePe, PayPal, or Venmo QR image. It will be visible to all members in your groups so they can scan &amp; pay you easily.
                </p>

                <div className="qr-preview-box" style={{ marginBottom: 12 }}>
                  {paymentQrData ? (
                    <img src={paymentQrData} alt="Your Payment QR" />
                  ) : (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      <QrCode size={42} style={{ opacity: 0.4, marginBottom: 6 }} />
                      <div>No QR uploaded yet</div>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <label className="btn btn-secondary" style={{ flex: 1, cursor: 'pointer' }}>
                    <Upload size={15} />
                    <span>{paymentQrData ? 'Replace QR Image' : 'Upload QR Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleQrFileChange}
                    />
                  </label>
                  {paymentQrData && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => setPaymentQrData(null)}
                      title="Remove QR code"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile & QR'}
              </button>
            </div>
          </form>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '22px 0' }} />

          <form onSubmit={handleChangePassword}>
            <h4 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Lock size={16} /> Change Password
            </h4>
            <div className="grid-2">
              <div className="field">
                <label>Current Password</label>
                <input
                  type="password"
                  className="input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>New Password</label>
                <input
                  type="password"
                  className="input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-secondary btn-sm" disabled={saving}>
                Update Password
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
