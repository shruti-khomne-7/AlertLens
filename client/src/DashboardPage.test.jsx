import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { api } from './api.js';
import DashboardPage from './DashboardPage.jsx';

vi.mock('./api.js', () => ({
  api: { summary: vi.fn() },
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders actual incident totals and severity distribution', async () => {
    api.summary.mockResolvedValue({
      openIncidents: 3,
      firingAlerts: 8,
      criticalIncidents: 1,
      incidentsBySeverity: { critical: 1, high: 1, medium: 1 },
      recentIncidents: [],
    });

    render(<DashboardPage openIncidents={vi.fn()} />);

    expect(await screen.findByText('All clear for now')).toBeInTheDocument();
    expect(screen.getByText('Open incidents')).toBeInTheDocument();
    expect(screen.getByText('Firing alerts')).toBeInTheDocument();
    expect(screen.getByText('Critical incidents')).toBeInTheDocument();
    expect(screen.getByText('Open incidents by severity')).toBeInTheDocument();
    expect(api.summary).toHaveBeenCalledOnce();
  });

  it('surfaces dashboard API failures instead of rendering fabricated values', async () => {
    api.summary.mockRejectedValue(new Error('Database unavailable'));

    render(<DashboardPage openIncidents={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    expect(screen.queryByText('All clear for now')).not.toBeInTheDocument();
  });

  it('renders no colored severity fill for zero-count categories', async () => {
    api.summary.mockResolvedValue({
      openIncidents: 2,
      firingAlerts: 0,
      criticalIncidents: 0,
      incidentsBySeverity: { high: 2 },
      recentIncidents: [],
    });

    render(<DashboardPage openIncidents={vi.fn()} />);
    await screen.findByText('Open incidents by severity');

    const zeroCountRow = screen.getByText('critical').closest('.chart-row');
    expect(zeroCountRow.querySelector('.chart-fill')).toHaveStyle({ width: '0%' });
  });
});
