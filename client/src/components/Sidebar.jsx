import React from 'react';
import {
  Wallet,
  LayoutDashboard,
  Users,
  Plus,
  QrCode,
  Sun,
  Moon,
  LogOut,
  X,
} from 'lucide-react';
import { formatSignedMoney } from '../api/client';

export default function Sidebar({
  user,
  groups,
  activeView,
  activeGroupId,
  onSelectDashboard,
  onSelectGroup,
  onOpenCreateGroup,
  onOpenProfile,
  onLogout,
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <div className="brand">
          <div className="brand-icon">
            <Wallet size={19} />
          </div>
          <span>Split-It</span>
        </div>
        {mobileOpen && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCloseMobile} aria-label="Close menu">
            <X size={18} />
          </button>
        )}
      </div>

      <button
        type="button"
        className={`nav-item ${activeView === 'dashboard' ? 'active' : ''}`}
        onClick={() => {
          onSelectDashboard();
          onCloseMobile();
        }}
      >
        <span className="nav-item-left">
          <LayoutDashboard size={17} />
          <span>Dashboard</span>
        </span>
      </button>

      <div className="nav-section-label">
        <span>Your Groups ({groups.length})</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: '2px 6px' }}
          onClick={() => {
            onOpenCreateGroup();
            onCloseMobile();
          }}
          title="Create or join group"
        >
          <Plus size={15} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {groups.map((g) => {
          const isSelected = activeView === 'group' && activeGroupId === g.id;
          const net = Number(g.myNetBalanceCents || 0);
          return (
            <button
              key={g.id}
              type="button"
              className={`nav-item ${isSelected ? 'active' : ''}`}
              onClick={() => {
                onSelectGroup(g.id);
                onCloseMobile();
              }}
            >
              <span className="nav-item-left">
                <Users size={16} />
                <span className="nav-item-title">{g.name}</span>
              </span>
              {net !== 0 && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: net > 0 ? 'var(--emerald)' : 'var(--rose)',
                  }}
                >
                  {formatSignedMoney(net, g.currency)}
                </span>
              )}
            </button>
          );
        })}

        {groups.length === 0 && (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '8px 10px' }}>
            No groups yet. Create or join one!
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn btn-secondary"
        style={{ width: '100%', marginTop: 14 }}
        onClick={() => {
          onOpenCreateGroup();
          onCloseMobile();
        }}
      >
        <Plus size={16} /> New / Join Group
      </button>

      <div className="sidebar-footer">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ width: '100%', justifyContent: 'space-between' }}
          onClick={() => {
            onOpenProfile();
            onCloseMobile();
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <QrCode size={15} />
            <span>{user.payment_qr_data ? 'Manage My QR' : 'Upload Payment QR'}</span>
          </span>
          <span className={`badge ${user.payment_qr_data ? 'badge-emerald' : 'badge-amber'}`}>
            {user.payment_qr_data ? 'Ready' : 'Add'}
          </span>
        </button>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ flex: 1, border: '1px solid var(--border)' }}
            onClick={onToggleTheme}
            title="Toggle light/dark theme"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ flex: 1, border: '1px solid var(--border)' }}
            onClick={onLogout}
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>
        </div>

        <div
          className="user-card"
          onClick={() => {
            onOpenProfile();
            onCloseMobile();
          }}
          role="button"
          tabIndex={0}
        >
          <div className="avatar" style={{ background: user.avatar_color }}>
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.name}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user.payment_handle || user.email}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
