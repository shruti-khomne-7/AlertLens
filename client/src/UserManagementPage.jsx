import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

const initialForm = { displayName: '', email: '', password: '', role: 'responder' };

export default function UserManagementPage() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.users();
      setUsers(result.users);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.createUser(form);
      setForm(initialForm);
      setMessage('User created.');
      await loadUsers();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="admin-stack">
      <section className="panel">
        <div className="panel-heading">
          <div><p className="eyebrow">ACCESS CONTROL</p><h2>Create a team account</h2></div>
        </div>
        <form className="user-form" onSubmit={submit}>
          <label htmlFor="new-user-name">Display name<input id="new-user-name" required maxLength={120} value={form.displayName} onChange={(event) => update('displayName', event.target.value)} /></label>
          <label htmlFor="new-user-email">Work email<input id="new-user-email" required type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
          <div className="user-password-field">
            <label htmlFor="new-user-password">Initial password</label>
            <input id="new-user-password" required type="password" autoComplete="new-password" minLength={12} maxLength={200} value={form.password} onChange={(event) => update('password', event.target.value)} />
            <small>At least 12 characters. Share it using an approved secure channel.</small>
          </div>
          <label htmlFor="new-user-role">Role<select id="new-user-role" value={form.role} onChange={(event) => update('role', event.target.value)}><option value="responder">Responder</option><option value="viewer">Viewer</option><option value="admin">Admin</option></select></label>
          <button className="button button-primary" disabled={saving}>{saving ? 'Creating…' : 'Create user'}</button>
        </form>
        {error && <p className="alert-message" role="alert">{error}</p>}
        {message && <p className="success-message" role="status">{message}</p>}
      </section>
      <section className="panel">
        <div className="panel-heading"><div><p className="eyebrow">TEAM DIRECTORY</p><h2>Enabled users</h2></div><span className="result-count">{users.length}</span></div>
        {loading ? <p className="state-message" aria-live="polite">Loading team members…</p> : error && users.length === 0 ? null : users.length === 0 ? (
          <div className="empty-state"><h3>No team accounts yet</h3><p>Create an account to invite a responder or viewer.</p></div>
        ) : (
          <div className="user-list">
            {users.map((user) => (
              <article className="user-row" key={user.id}>
                <span className="avatar user-avatar" aria-hidden="true">{user.displayName.slice(0, 1).toUpperCase()}</span>
                <div><strong>{user.displayName}</strong><small>{user.email}</small></div>
                <span className="status-chip">{user.role}</span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
