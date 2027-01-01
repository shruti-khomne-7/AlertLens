import { useState } from 'react';
import { useAuth } from './auth-context.jsx';

export default function LoginPage() {
  const { signIn, error } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    await signIn(email, password);
    setSubmitting(false);
  }

  return (
    <main className="login-layout">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">A</div>
        <p className="eyebrow">ALERT OPERATIONS</p>
        <h1 id="login-title">Welcome back</h1>
        <p className="muted">Sign in to review alerts and coordinate incident response.</p>
        {error && <p className="alert-message" role="alert">{error}</p>}
        <form onSubmit={submit}>
          <label htmlFor="email">Work email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={200}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button className="button button-primary button-wide" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="login-note">Access is provisioned by your AlertLens administrator.</p>
      </section>
    </main>
  );
}
