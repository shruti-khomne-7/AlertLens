import { useEffect, useState } from 'react';
import { useAuth } from './auth-context.jsx';
import { api } from './api.js';

export default function LoginPage() {
  const { signIn, error } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demo, setDemo] = useState(null);
  const [demoStatus, setDemoStatus] = useState('loading');
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    let active = true;
    api.demoAccess()
      .then((access) => {
        if (!active) return;
        if (typeof access?.email !== 'string' || !access.email
          || typeof access.password !== 'string' || !access.password) {
          setDemoStatus('pending');
          return;
        }
        setDemo(access);
        setDemoStatus('ready');
      })
      .catch((requestError) => {
        if (active) setDemoStatus(requestError.status === 404 ? 'pending' : 'error');
      });
    return () => { active = false; };
  }, []);

  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus(`${label} copied.`);
    } catch {
      setCopyStatus('Clipboard unavailable. Select the credentials to copy them, or use Fill in demo credentials.');
    }
  }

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
        <section className="demo-login" aria-labelledby="demo-login-title">
          <h2 id="demo-login-title">Assessment demo</h2>
          {demoStatus === 'ready' && demo ? (
            <p className="muted">Use this public viewer account to explore synthetic data.</p>
          ) : (
            <p className="demo-feedback" role={demoStatus === 'error' ? 'alert' : 'status'}>
              {demoStatus === 'loading' && 'Checking demo access…'}
              {demoStatus === 'pending' && 'Demo access has not been configured for this deployment. Ask an administrator to enable and provision the viewer account.'}
              {demoStatus === 'error' && 'Demo access could not be loaded. Please try again later.'}
            </p>
          )}
          {demoStatus === 'ready' && demo && (
            <>
            <div className="demo-credential"><code>{demo.email}</code><button type="button" className="text-button" onClick={() => copy(demo.email, 'Email')}>Copy email</button></div>
            <div className="demo-credential"><code>{demo.password}</code><button type="button" className="text-button" onClick={() => copy(demo.password, 'Password')}>Copy password</button></div>
            <button type="button" className="button button-secondary" disabled={submitting} onClick={() => {
              setEmail(demo.email);
              setPassword(demo.password);
              setCopyStatus('Demo credentials filled in. Select Sign in to continue.');
            }}>Fill in demo credentials</button>
            <p className="demo-feedback" role="status">{copyStatus}</p>
            </>
          )}
        </section>
        {!demo && <p className="login-note">Access is provisioned by your AlertLens administrator.</p>}
      </section>
    </main>
  );
}
