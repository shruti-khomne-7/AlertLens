import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LoginPage from './LoginPage.jsx';
import { api } from './api.js';
import { useAuth } from './auth-context.jsx';

vi.mock('./api.js', () => ({
  api: { demoAccess: vi.fn() },
}));

vi.mock('./auth-context.jsx', () => ({
  useAuth: vi.fn(),
}));

describe('LoginPage demo access', () => {
  const credentials = { email: 'viewer@example.test', password: 'viewer-test-password' };
  let writeText;

  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ signIn: vi.fn(), error: '' });
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    api.demoAccess.mockResolvedValue(credentials);
  });

  it('displays configured credentials and copies them', async () => {
    render(<LoginPage />);

    expect(await screen.findByText(credentials.email)).toBeInTheDocument();
    expect(screen.getByText(credentials.password)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy email' }));
    expect(writeText).toHaveBeenCalledWith(credentials.email);
    expect(await screen.findByRole('status')).toHaveTextContent('Email copied.');

    fireEvent.click(screen.getByRole('button', { name: 'Copy password' }));
    expect(writeText).toHaveBeenCalledWith(credentials.password);
    expect(await screen.findByRole('status')).toHaveTextContent('Password copied.');
  });

  it('explains that provisioning is pending when demo access is not configured', async () => {
    api.demoAccess.mockRejectedValue({ status: 404 });

    render(<LoginPage />);

    expect(await screen.findByRole('status'))
      .toHaveTextContent('Demo access has not been configured for this deployment.');
    expect(screen.queryByRole('button', { name: 'Copy email' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy password' })).not.toBeInTheDocument();
  });

  it('reports access errors without showing credentials', async () => {
    api.demoAccess.mockRejectedValue(new Error('Network unavailable'));

    render(<LoginPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Demo access could not be loaded.');
    expect(screen.queryByText(credentials.email)).not.toBeInTheDocument();
  });
});
