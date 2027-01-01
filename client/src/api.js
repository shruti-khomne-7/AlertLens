export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message ?? 'The request could not be completed.',
      response.status,
      payload?.error?.details,
    );
  }
  return payload;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

export const api = {
  session: () => apiRequest('/api/auth/me'),
  summary: () => apiRequest('/api/dashboard/summary'),
  demoAccess: () => apiRequest('/api/assessment-demo/access'),
  generateDemoIncident: () => apiRequest('/api/assessment-demo/incident', json('POST', {})),
  login: (email, password) => apiRequest('/api/auth/login', json('POST', { email, password })),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
  users: () => apiRequest('/api/auth/users'),
  createUser: (user) => apiRequest('/api/auth/users', json('POST', user)),
  alerts: (query = '') => apiRequest(`/api/alerts${query ? `?${query}` : ''}`),
  alert: (id) => apiRequest(`/api/alerts/${encodeURIComponent(id)}`),
  incidents: (query = '') => apiRequest(`/api/incidents${query ? `?${query}` : ''}`),
  incident: (id) => apiRequest(`/api/incidents/${encodeURIComponent(id)}`),
  changeIncidentStatus: (id, status, expectedVersion) =>
    apiRequest(`/api/incidents/${encodeURIComponent(id)}/status`, json('PATCH', { status, expectedVersion })),
  assignIncident: (id, userId, expectedVersion) =>
    apiRequest(`/api/incidents/${encodeURIComponent(id)}/assignee`, json('PATCH', { userId, expectedVersion })),
  addIncidentNote: (id, note, expectedVersion) =>
    apiRequest(`/api/incidents/${encodeURIComponent(id)}/notes`, json('POST', { note, expectedVersion })),
};
