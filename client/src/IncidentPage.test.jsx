import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from './api.js';
import IncidentPage from './IncidentPage.jsx';

vi.mock('./api.js', () => ({
  api: {
    incidents: vi.fn(),
    incident: vi.fn(),
    users: vi.fn(),
    changeIncidentStatus: vi.fn(),
    assignIncident: vi.fn(),
    addIncidentNote: vi.fn(),
  },
}));

vi.mock('./auth-context.jsx', () => ({
  useAuth: () => ({ user: { id: 'responder-id', role: 'responder' } }),
}));

const incident = {
  _id: 'incident-id',
  title: 'Checkout latency',
  service: 'checkout',
  environment: 'production',
  severity: 'high',
  status: 'open',
  alertCount: 2,
  lastAlertAt: new Date().toISOString(),
  version: 3,
};

describe('IncidentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.incidents.mockResolvedValue({ items: [incident], nextCursor: null });
    api.incident.mockResolvedValue({ incident, alerts: [], events: [] });
    api.users.mockResolvedValue({ users: [] });
    api.changeIncidentStatus.mockResolvedValue({ incident: { ...incident, status: 'acknowledged', version: 4 } });
  });

  it('shows live incidents and sends the current version on status changes', async () => {
    const user = userEvent.setup();
    render(<IncidentPage />);

    await user.click(await screen.findByRole('button', { name: 'View Checkout latency' }));
    expect(await screen.findByRole('dialog', { name: 'Checkout latency' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mark acknowledged' }));

    expect(api.changeIncidentStatus).toHaveBeenCalledWith('incident-id', 'acknowledged', 3);
    expect(screen.getByText('No linked alerts.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('reports server query failures', async () => {
    api.incidents.mockRejectedValue(new Error('Request failed'));
    render(<IncidentPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed');
  });

  it('does not leave the incident drawer in a loading state after detail retrieval fails', async () => {
    api.incident.mockRejectedValue(new Error('Incident detail unavailable'));
    const user = userEvent.setup();
    render(<IncidentPage />);
    await user.click(await screen.findByRole('button', { name: 'View Checkout latency' }));
    expect(await screen.findByText('Incident details could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText('Loading incident details…')).not.toBeInTheDocument();
  });
});
