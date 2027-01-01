import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { IncidentDetails } from './IncidentPage.jsx';

function SummaryCard({ label, value, note, tone }) {
  return (
    <article className={`summary-card ${tone}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{note}</span>
    </article>
  );
}

export default function DashboardPage({ openIncidents, assessmentDemo }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [demoMessage, setDemoMessage] = useState('');
  const [demoError, setDemoError] = useState('');
  const [demoIncidentId, setDemoIncidentId] = useState(null);
  const closeDemoIncident = useCallback(() => setDemoIncidentId(null), []);

  async function generateDemo() {
    setGenerating(true);
    setDemoMessage('');
    setDemoError('');
    try {
      const result = await api.generateDemoIncident();
      setDemoIncidentId(result.incidentId);
      setDemoMessage(result.generated ? 'Synthetic incident generated.' : 'Existing synthetic incident opened.');
      try {
        setSummary(await api.summary());
      } catch {
        setDemoError('The incident is available. Dashboard metrics could not be refreshed.');
      }
    } catch (requestError) {
      setDemoError(requestError.message);
    } finally {
      setGenerating(false);
    }
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.summary()
      .then((result) => {
        if (active) {
          setSummary(result);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading) return <p className="state-message" aria-live="polite">Loading workspace metrics…</p>;
  if (error) return <section className="state-card error-state" role="alert"><h2>Dashboard unavailable</h2><p>{error}</p></section>;
  if (!summary) return null;

  return (
    <div className="dashboard-stack">
      {assessmentDemo && (
        <section className="panel demo-panel" aria-labelledby="demo-panel-title">
          <div className="panel-heading">
            <div>
              <h2 id="demo-panel-title">Synthetic assessment data</h2>
              <p className="muted">See how related checkout alerts and a deployment become an incident. Repeat visits open the same scenario.</p>
            </div>
            <button type="button" className="button button-primary" aria-disabled={generating}
              onClick={() => { if (!generating) void generateDemo(); }}>
              {generating ? 'Generating…' : 'Generate demo incident'}
            </button>
          </div>
          <div role="status">{demoMessage}</div>
          {demoError && <p className="alert-message" role="alert">{demoError}</p>}
        </section>
      )}
      <div className="summary-grid">
        <SummaryCard label="Open incidents" value={summary.openIncidents} note="Needs team attention" tone="violet" />
        <SummaryCard label="Firing alerts" value={summary.firingAlerts} note="Active alert signals" tone="blue" />
        <SummaryCard label="Critical incidents" value={summary.criticalIncidents} note="Highest severity" tone="rose" />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div><p className="eyebrow">LIVE OPERATIONS</p><h2>Recent open incidents</h2></div>
          <button className="text-button" onClick={openIncidents}>View all incidents</button>
        </div>
        {summary.recentIncidents.length === 0 ? (
          <div className="empty-state"><span className="empty-check" aria-hidden="true">✓</span><h3>All clear for now</h3><p>No open incidents are currently recorded.</p></div>
        ) : (
          <div className="recent-list">
            {summary.recentIncidents.map((incident) => (
              <article className="recent-row" key={incident._id}>
                <span className={`severity-dot severity-${incident.severity}`} aria-label={`${incident.severity} severity`} />
                <div className="recent-main"><strong>{incident.title}</strong><span>{incident.service} · {incident.environment}</span></div>
                <span className={`status-chip status-${incident.status}`}>{incident.status.replace('_', ' ')}</span>
                <span className="recent-count">{incident.alertCount} alerts</span>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="panel severity-panel">
        <div className="panel-heading"><div><p className="eyebrow">CURRENT LOAD</p><h2>Open incidents by severity</h2></div></div>
        <div className="severity-chart" role="img" aria-label="Open incidents grouped by severity">
          {['critical', 'high', 'medium', 'low', 'info'].map((severity) => {
            const count = summary.incidentsBySeverity[severity] ?? 0;
            const width = count > 0 && summary.openIncidents
              ? Math.max(4, (count / summary.openIncidents) * 100)
              : 0;
            return (
              <div className="chart-row" key={severity}>
                <span>{severity}</span>
                <div className="chart-track"><span className={`chart-fill chart-${severity}`} style={{ width: `${width}%` }} /></div>
                <strong>{count}</strong>
              </div>
            );
          })}
        </div>
      </section>
      {demoIncidentId && <IncidentDetails incidentId={demoIncidentId} onClose={closeDemoIncident} />}
    </div>
  );
}
