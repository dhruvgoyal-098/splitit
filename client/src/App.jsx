import React, { useState, useEffect, useCallback } from 'react';
import { Menu, Wallet } from 'lucide-react';
import { apiRequest, getToken, setToken } from './api/client';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import GroupView from './components/GroupView';
import CreateGroupModal from './components/CreateGroupModal';
import ProfileModal from './components/ProfileModal';

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [dashboard, setDashboard] = useState({
    summary: { totalOwedToUserCents: 0, totalUserOwesCents: 0, netBalanceCents: 0, groupCount: 0 },
    groups: [],
    recentActivity: [],
  });
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'group'
  const [activeGroupId, setActiveGroupId] = useState(null);
  const [groupDetails, setGroupDetails] = useState(null);

  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('splitit_theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('splitit_theme', theme);
  }, [theme]);

  const loadDashboard = useCallback(async () => {
    const data = await apiRequest('/groups/dashboard');
    setDashboard(data);
    return data;
  }, []);

  const loadGroup = useCallback(async (groupId) => {
    const data = await apiRequest(`/groups/${groupId}`);
    setGroupDetails(data);
    return data;
  }, []);

  useEffect(() => {
    async function bootstrap() {
      if (!getToken()) {
        setCheckingAuth(false);
        return;
      }
      try {
        const me = await apiRequest('/auth/me');
        setUser(me.user);
        await loadDashboard();
      } catch {
        setToken('');
        setUser(null);
      } finally {
        setCheckingAuth(false);
      }
    }
    bootstrap();
  }, [loadDashboard]);

  async function handleAuthenticated(loggedInUser) {
    setUser(loggedInUser);
    setActiveView('dashboard');
    setActiveGroupId(null);
    setGroupDetails(null);
    await loadDashboard();
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    setGroupDetails(null);
    setActiveGroupId(null);
    setActiveView('dashboard');
  }

  async function handleSelectGroup(groupId) {
    setActiveGroupId(groupId);
    setActiveView('group');
    await loadGroup(groupId);
  }

  async function handleGroupUpdated(updatedDetails) {
    setGroupDetails(updatedDetails);
    await loadDashboard();
  }

  async function handleGroupReady(newDetails) {
    setShowCreateGroup(false);
    setGroupDetails(newDetails);
    setActiveGroupId(newDetails.group.id);
    setActiveView('group');
    await loadDashboard();
  }

  async function handleGroupDeleted() {
    setGroupDetails(null);
    setActiveGroupId(null);
    setActiveView('dashboard');
    await loadDashboard();
  }

  async function handleUserUpdated(updatedUser) {
    setUser(updatedUser);
    await loadDashboard();
    if (activeView === 'group' && activeGroupId) {
      await loadGroup(activeGroupId);
    }
  }

  if (checkingAuth) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        Loading Split-It...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      <div className="mobile-topbar">
        <div className="brand" style={{ fontSize: '1.1rem' }}>
          <div className="brand-icon" style={{ width: 30, height: 30 }}>
            <Wallet size={16} />
          </div>
          <span>Split-It</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
        >
          <Menu size={18} />
        </button>
      </div>

      <Sidebar
        user={user}
        groups={dashboard.groups}
        activeView={activeView}
        activeGroupId={activeGroupId}
        onSelectDashboard={() => {
          setActiveView('dashboard');
          loadDashboard();
        }}
        onSelectGroup={handleSelectGroup}
        onOpenCreateGroup={() => setShowCreateGroup(true)}
        onOpenProfile={() => setShowProfile(true)}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="main-content">
        {activeView === 'dashboard' && (
          <Dashboard
            user={user}
            dashboard={dashboard}
            onSelectGroup={handleSelectGroup}
            onOpenCreateGroup={() => setShowCreateGroup(true)}
            onOpenProfile={() => setShowProfile(true)}
          />
        )}

        {activeView === 'group' && groupDetails && (
          <GroupView
            details={groupDetails}
            currentUserId={user.id}
            theme={theme}
            onGroupUpdated={handleGroupUpdated}
            onGroupDeleted={handleGroupDeleted}
            onOpenProfile={() => setShowProfile(true)}
          />
        )}
      </main>

      {showCreateGroup && (
        <CreateGroupModal
          defaultCurrency={user.default_currency}
          onClose={() => setShowCreateGroup(false)}
          onGroupReady={handleGroupReady}
        />
      )}

      {showProfile && (
        <ProfileModal
          user={user}
          onClose={() => setShowProfile(false)}
          onUserUpdated={handleUserUpdated}
        />
      )}
    </div>
  );
}
