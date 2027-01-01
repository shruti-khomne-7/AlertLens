import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import useDialogA11y from './use-dialog-a11y.js';

function AlertDetails({ alertId, onClose }) {
  const dialogRef = useRef(null);
  const [alert, setAlert] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.alert(alertId)
      .then((result) => { if (active) setAlert(result.alert); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [alertId]);
  useDialogA11y(dialogRef, onClose);

  return (
    <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} tabIndex="-1" className="details-drawer" role="dialog" aria-modal="true" aria-labelledby="alert-details-title">
        <button className="icon-button drawer-close" onClick={onClose} aria-label="Close alert details">×</button>
        {error ? <p className="alert-message" role="alert">{error}</p> : !alert ? <p className="state-message">Loading alert details…</p> : (
          <>
            <p className="eyebrow">ALERT DETAILS</p>
            <h2 id="alert-details-title">{alert.title}</h2>
            <p className="muted">{alert.description || 'No description supplied.'}</p>
            <dl className="details-list">
              <div><dt>Service</dt><dd>{alert.service} · {alert.environment}</dd></div>
              <div><dt>Source</dt><dd>{alert.source}</dd></div>
              <div><dt>Severity</dt><dd><span className={`status-chip severity-bg-${alert.severity}`}>{alert.severity}</span></dd></div>
              <div><dt>Status</dt><dd>{alert.status}</dd></div>
              <div><dt>Occurrences</dt><dd>{alert.occurrenceCount}</dd></div>
              <div><dt>First seen</dt><dd>{new Date(alert.firstSeenAt).toLocaleString()}</dd></div>
              <div><dt>Last seen</dt><dd>{new Date(alert.lastSeenAt).toLocaleString()}</dd></div>
              <div><dt>Incident</dt><dd>{alert.incidentId?.title ?? 'Not correlated'}</dd></div>
            </dl>
          </>
        )}
      </section>
    </div>
  );
}

export default function AlertPage() {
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
      setPage(await api.alerts(query.toString()));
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
      <div className="panel-heading"><div><p className="eyebrow">EVENT STREAM</p><h2>Alerts</h2></div><span className="result-count">{page.items.length} on this page</span></div>
      <form className="filter-bar" onSubmit={applyFilters}>
        <label className="search-field"><span className="sr-only">Search alerts</span><span aria-hidden="true">⌕</span><input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Search title, service, source…" /></label>
        <label><span className="sr-only">Severity filter</span><select value={filters.severity} onChange={(event) => setFilters({ ...filters, severity: event.target.value })}><option value="">All severities</option><option>critical</option><option>high</option><option>medium</option><option>low</option><option>info</option></select></label>
        <label><span className="sr-only">Status filter</span><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option><option value="firing">Firing</option><option value="resolved">Resolved</option></select></label>
        <button className="button button-primary">Apply filters</button>
      </form>
      {error && <p className="alert-message" role="alert">{error}</p>}
      {loading ? <p className="state-message" aria-live="polite">Loading alerts…</p> : page.items.length === 0 ? <div className="empty-state"><h3>No matching alerts</h3><p>Try adjusting your filters or wait for a new alert event.</p></div> : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>Alert</th><th>Service</th><th>Severity</th><th>Status</th><th>Occurrences</th><th>Last seen</th><th><span className="sr-only">Details</span></th></tr></thead>
            <tbody>{page.items.map((alert) => (
              <tr key={alert._id}>
                <td><button className="table-link" onClick={() => setSelectedId(alert._id)}>{alert.title}<small>{alert.source}</small></button></td>
                <td>{alert.service}<small className="cell-sub">{alert.environment}</small></td>
                <td><span className={`severity-label severity-text-${alert.severity}`}><span className={`severity-dot severity-${alert.severity}`} />{alert.severity}</span></td>
                <td><span className={`status-chip ${alert.status === 'firing' ? 'status-firing' : 'status-resolved'}`}>{alert.status}</span></td>
                <td>{alert.occurrenceCount}</td>
                <td>{new Date(alert.lastSeenAt).toLocaleString()}</td>
                <td><button className="icon-button" aria-label={`View ${alert.title}`} onClick={() => setSelectedId(alert._id)}>↗</button></td>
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
      {selectedId && <AlertDetails alertId={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
