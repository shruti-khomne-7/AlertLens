import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import UserManagementPage from './UserManagementPage.jsx';
import { api } from './api.js';

vi.mock('./api.js', () => ({
  api: { users: vi.fn(), createUser: vi.fn() },
}));

describe('UserManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.users.mockResolvedValue({
      users: [{ id: 'admin-1', displayName: 'Admin Person', email: 'admin@example.test', role: 'admin' }],
    });
  });

  it('creates an administrator-provisioned account and reloads the team directory', async () => {
    api.createUser.mockResolvedValue({
      user: { id: 'responder-1', displayName: 'New Responder', email: 'responder@example.test', role: 'responder' },
    });

    render(<UserManagementPage />);
    await screen.findByText('Admin Person');
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'New Responder' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'responder@example.test' } });
    fireEvent.change(screen.getByLabelText('Initial password'), { target: { value: 'long-enough-test-password' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'responder' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create user' }));

    await screen.findByRole('status');
    expect(api.createUser).toHaveBeenCalledWith({
      displayName: 'New Responder',
      email: 'responder@example.test',
      password: 'long-enough-test-password',
      role: 'responder',
    });
    await waitFor(() => expect(api.users).toHaveBeenCalledTimes(2));
  });

  it('shows server errors rather than implying account creation succeeded', async () => {
    api.createUser.mockRejectedValue(new Error('Email is already registered'));
    render(<UserManagementPage />);
    await screen.findByText('Admin Person');
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Existing Person' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'admin@example.test' } });
    fireEvent.change(screen.getByLabelText('Initial password'), { target: { value: 'long-enough-test-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create user' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered');
  });
});
