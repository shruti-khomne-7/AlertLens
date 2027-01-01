import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from './api.js';
import AlertPage from './AlertPage.jsx';

vi.mock('./api.js', () => ({
  api: {
    alerts: vi.fn(),
    alert: vi.fn(),
  },
}));

describe('AlertPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.alerts.mockResolvedValue({ items: [], nextCursor: null });
  });

  it('renders a useful empty state and applies server-side search filters', async () => {
    const user = userEvent.setup();
    render(<AlertPage />);

    expect(await screen.findByText('No matching alerts')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Search alerts' }), 'checkout');
    await user.selectOptions(screen.getByLabelText('Severity filter'), 'critical');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      expect(api.alerts).toHaveBeenLastCalledWith(expect.stringContaining('search=checkout'));
    });
    expect(api.alerts).toHaveBeenLastCalledWith(expect.stringContaining('severity=critical'));
  });

  it('loads real alert details into an accessible dismissible dialog', async () => {
    const user = userEvent.setup();
    api.alerts.mockResolvedValue({
      items: [{
        _id: 'alert-id',
        title: 'Checkout latency',
        source: 'monitor',
        service: 'checkout',
        environment: 'prod',
        severity: 'high',
        status: 'firing',
        occurrenceCount: 2,
        lastSeenAt: new Date().toISOString(),
      }],
      nextCursor: null,
    });
    api.alert.mockResolvedValue({
      alert: {
        title: 'Checkout latency',
        description: 'p95 threshold exceeded',
        service: 'checkout',
        environment: 'prod',
        source: 'monitor',
        severity: 'high',
        status: 'firing',
        occurrenceCount: 2,
        firstSeenAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        incidentId: { title: 'checkout: latency' },
      },
    });
    render(<AlertPage />);

    await user.click(await screen.findByRole('button', { name: 'View Checkout latency' }));
    expect(await screen.findByRole('dialog', { name: 'Checkout latency' })).toBeInTheDocument();
    expect(screen.getByText('p95 threshold exceeded')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
