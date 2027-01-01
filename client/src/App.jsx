import { useState } from 'react';
import { useAuth } from './auth-context.jsx';
import LoginPage from './LoginPage.jsx';
import DashboardPage from './DashboardPage.jsx';
import AlertPage from './AlertPage.jsx';
import IncidentPage from './IncidentPage.jsx';
import UserManagementPage from './UserManagementPage.jsx';

const navigation = [
  { id: 'overview', label: 'Overview', icon: '◫' },
  { id: 'incidents', label: 'Incidents', icon: '◉' },
  { id: 'alerts', label: 'Alerts', icon: '⌁' },
];

export default function App() {
  const { user, loading, error, signOut } = useAuth();
  const [activeView, setActiveView] = useState('overview');
  const visibleNavigation = user?.role === 'admin'
    ? [...navigation, { id: 'team', label: 'Team', icon: '♙' }]
    : navigation;

  if (loading) {
    return <main className="loading-screen" aria-live="polite">Checking your session…</main>;
  }
  if (!user) return <LoginPage />;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <a className="wordmark" href="#overview" onClick={() => setActiveView('overview')}>
          <span className="brand-mark" aria-hidden="true">A</span>
          <span>Alert<span className="wordmark-light">Lens</span></span>
        </a>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {visibleNavigation.map((item) => (
            <button
              className={`nav-item${activeView === item.id ? ' is-active' : ''}`}
              key={item.id}
              onClick={() => setActiveView(item.id)}
              aria-current={activeView === item.id ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-summary">
            <span className="avatar" aria-hidden="true">{user.displayName.slice(0, 1).toUpperCase()}</span>
            <span className="profile-name">{user.displayName}<small>{user.role}</small></span>
          </div>
          <button className="sign-out" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <main className="main-content" id="main-content">
        {error && <p className="alert-message" role="alert">{error}</p>}
        <header className="topbar">
          <span className="eyebrow">OPERATIONS CENTER</span>
          <span className="user-pill">{user.email}</span>
        </header>
        <section className="page-heading">
          <div>
            <p className="eyebrow">YOUR WORKSPACE</p>
            <h1>{visibleNavigation.find((item) => item.id === activeView)?.label}</h1>
          </div>
          <span className="environment-badge"><span /> Operations console</span>
        </section>
        {activeView === 'overview' && <DashboardPage key={user.id} assessmentDemo={user.assessmentDemo} openIncidents={() => setActiveView('incidents')} />}
        {activeView === 'alerts' && <AlertPage />}
        {activeView === 'incidents' && <IncidentPage />}
        {activeView === 'team' && user.role === 'admin' && <UserManagementPage />}
      </main>
    </div>
  );
}
