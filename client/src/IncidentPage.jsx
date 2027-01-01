import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useAuth } from './auth-context.jsx';
import useDialogA11y from './use-dialog-a11y.js';

const transitionMap = {
  open: ['acknowledged', 'investigating', 'resolved'],
  acknowledged: ['open', 'investigating', 'resolved'],
  investigating: ['open', 'acknowledged', 'resolved'],
  resolved: [],
};

export function IncidentDetails({ incidentId, onClose }) {
  const dialogRef = useRef(null);
  const { user } = useAuth();
  const [detail, setDetail] = useState(null);
  const [users, setUsers] = useState([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    const result = await api.incident(incidentId);
    setDetail(result);
  }, [incidentId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.incident(incidentId),
      user.role === 'viewer' ? Promise.resolve({ users: [] }) : api.users(),
    ]).then(([incident, directory]) => {
      if (active) {
        setDetail(incident);
        setUsers(directory.users);
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    });
    return () => { active = false; };
  }, [incidentId, user.role]);
  useDialogA11y(dialogRef, onClose);

  async function mutate(action) {
    if (!detail) return;
    setSaving(true);
    setError('');
    try {
      await action(detail.incident.version);
      await reload();
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.status === 409) await reload();
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status) {
    await mutate((version) => api.changeIncidentStatus(incidentId, status, version));
  }

  async function assign(event) {
    const userId = event.target.value || null;
    await mutate((version) => api.assignIncident(incidentId, userId, version));
  }

  async function submitNote(event) {
    event.preventDefault();
    if (!note.trim()) return;
    await mutate(async (version) => {
      await api.addIncidentNote(incidentId, note.trim(), version);
      setNote('');
    });
  }

  return (
    <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} tabIndex="-1" className="details-drawer incident-drawer" role="dialog" aria-modal="true"
        aria-labelledby={detail ? 'incident-details-title' : undefined} aria-label={detail ? undefined : 'Incident details'}>
        <button className="icon-button drawer-close" onClick={onClose} aria-label="Close incident details">×</button>
        {error && <p className="alert-message" role="alert">{error}</p>}
        {!detail ? error
          ? <p className="state-message">Incident details could not be loaded.</p>
          : <p className="state-message" aria-live="polite">Loading incident details…</p>
          : (
          <>
            <p className="eyebrow">INCIDENT · {detail.incident.environment}</p>
            <h2 id="incident-details-title">{detail.incident.title}</h2>
            <p className="incident-subtitle">{detail.incident.service} · {detail.incident.alertCount} related alert{detail.incident.alertCount === 1 ? '' : 's'}</p>
            <div className="incident-control-row">
              <span className={`status-chip status-${detail.incident.status}`}>{detail.incident.status}</span>
              <span className={`status-chip severity-bg-${detail.incident.severity}`}>{detail.incident.severity}</span>
            </div>
            {user.role !== 'viewer' && (
              <section className="detail-controls">
                <h3>Response actions</h3>
                <div className="status-actions">
                  {(transitionMap[detail.incident.status] ?? []).map((status) => (
                    <button className={`button ${status === 'resolved' ? 'button-secondary' : 'button-primary'}`} key={status} disabled={saving} onClick={() => changeStatus(status)}>
                      {status === 'resolved' ? 'Resolve incident' : `Mark ${status}`}
                    </button>
                  ))}
                </div>
                <label className="assignment-field">Assignee
                  <select value={detail.incident.assigneeId?._id ?? ''} disabled={saving} onChange={assign}>
                    <option value="">Unassigned</option>
                    {users.map((candidate) => <option value={candidate.id} key={candidate.id}>{candidate.displayName} · {candidate.role}</option>)}
                  </select>
                </label>
              </section>
            )}
            <section className="detail-section">
              <h3>Related alerts <span>{detail.alerts.length}</span></h3>
              {detail.alerts.length ? detail.alerts.map((alert) => (
                <article className="evidence-card" key={alert._id}>
                  <span className={`severity-dot severity-${alert.severity}`} />
                  <div><strong>{alert.title}</strong><small>{alert.source} · {new Date(alert.firstSeenAt).toLocaleString()}</small></div>
                  <span className="evidence-count">×{alert.occurrenceCount}</span>
                </article>
              )) : <p className="muted">No linked alerts.</p>}
            </section>
            <section className="detail-section">
              <h3>Incident timeline <span>{detail.events.length}</span></h3>
              <ol className="timeline">
                {detail.events.map((event) => (
                  <li key={event._id} className={event.type === 'deployment_associated' ? 'timeline-deployment' : ''}>
                    <span className="timeline-marker" aria-hidden="true" />
                    <div className="timeline-entry">
                      <strong>{event.type.replaceAll('_', ' ')}</strong>
                      <small>{new Date(event.occurredAt).toLocaleString()}{event.actorId?.displayName ? ` · ${event.actorId.displayName}` : ''}</small>
                      {event.details.note && <p>{event.details.note}</p>}
                      {event.type === 'status_changed' && <p>{event.details.from} → {event.details.to}</p>}
                      {event.type === 'deployment_associated' && (
                        <div className="deployment-evidence">
                          <b>{event.deploymentId?.version ?? event.details.version}</b> · possible contributor
                          <small>{event.details.minutesBeforeIncident} minutes before first alert; {event.details.evidence}</small>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            {user.role !== 'viewer' && (
              <form className="note-form" onSubmit={submitNote}>
                <label htmlFor="incident-note">Add a timeline note</label>
                <textarea id="incident-note" rows="3" maxLength="4000" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Share an investigation update…" />
                <button className="button button-primary" disabled={saving || !note.trim()}>Add note</button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default function IncidentPage() {
  const [filters, setFilters] = useState({ search: '', severity: '', status: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState({ items: [], nextCursor: null });
  const [cursorStack, setCursorStack] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async (cursor) => {
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ limit: '25' });
    for (const [key, value] of Object.entries(applied)) {
      if (value) query.set(key, value);
    }
    if (cursor) query.set('cursor', cursor);
    try {
      setPage(await api.incidents(query.toString()));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => { load(cursorStack.at(-1)); }, [load, cursorStack]);

  function applyFilters(event) {
    event.preventDefault();
    setCursorStack([]);
    setApplied(filters);
  }

  return (
    <div className="panel">
      <div className="panel-heading"><div><p className="eyebrow">RESPONSE QUEUE</p><h2>Incidents</h2></div><span className="result-count">{page.items.length} on this page</span></div>
      <form className="filter-bar" onSubmit={applyFilters}>
        <label className="search-field"><span className="sr-only">Search incidents</span><span aria-hidden="true">⌕</span><input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Search title, service, environment…" /></label>
        <label><span className="sr-only">Severity filter</span><select value={filters.severity} onChange={(event) => setFilters({ ...filters, severity: event.target.value })}><option value="">All severities</option><option>critical</option><option>high</option><option>medium</option><option>low</option><option>info</option></select></label>
        <label><span className="sr-only">Status filter</span><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option><option value="open">Open</option><option value="acknowledged">Acknowledged</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option></select></label>
        <button className="button button-primary">Apply filters</button>
      </form>
      {error && <p className="alert-message" role="alert">{error}</p>}
      {loading ? <p className="state-message" aria-live="polite">Loading incidents…</p> : page.items.length === 0 ? <div className="empty-state"><span className="empty-check" aria-hidden="true">✓</span><h3>No matching incidents</h3><p>There are no incidents for this view. Try different filters.</p></div> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Alerts</th><th>Updated</th><th><span className="sr-only">Details</span></th></tr></thead>
            <tbody>{page.items.map((incident) => (
              <tr key={incident._id}>
                <td><button className="table-link" onClick={() => setSelectedId(incident._id)}>{incident.title}<small>{incident.environment}</small></button></td>
                <td>{incident.service}</td>
                <td><span className={`severity-label severity-text-${incident.severity}`}><span className={`severity-dot severity-${incident.severity}`} />{incident.severity}</span></td>
                <td><span className={`status-chip status-${incident.status}`}>{incident.status}</span></td>
                <td>{incident.alertCount}</td>
                <td>{new Date(incident.lastAlertAt).toLocaleString()}</td>
                <td><button className="icon-button" aria-label={`View ${incident.title}`} onClick={() => setSelectedId(incident._id)}>↗</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="pagination-bar">
        <button className="button button-secondary" disabled={!cursorStack.length || loading} onClick={() => setCursorStack(cursorStack.slice(0, -1))}>Previous</button>
        <span>Page {cursorStack.length + 1}</span>
        <button className="button button-secondary" disabled={!page.nextCursor || loading} onClick={() => setCursorStack([...cursorStack, page.nextCursor])}>Next</button>
      </div>
      {selectedId && <IncidentDetails incidentId={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
