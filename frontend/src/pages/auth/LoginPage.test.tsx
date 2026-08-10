// The role selector is a statement of intent: logging in "as a trainee" must
// never silently open a supervisor account (or vice versa). These tests pin
// that gate plus the two navigation outcomes and the failure path.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { useAuthStore } from '../../stores/authStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { login } from '../../lib/placeholderService';

const navigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}));
vi.mock('../../lib/placeholderService', () => ({ login: vi.fn() }));
vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn() }) }));

const account = (role: string) => ({
  user: { id: 1, email: 't@x.com', full_name: 'Tess', role },
  token: `${role}-token`,
});

async function submit(role?: 'Supervisor') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email Address'), 't@x.com');
  await user.type(screen.getByLabelText('Password'), 'password');
  if (role) await user.click(screen.getByLabelText(role));
  await user.click(screen.getByRole('button', { name: /log in to canecoach/i }));
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
    useNotificationStore.setState({ notifications: [] });
  });

  it('refuses a supervisor account when the selector says trainee', async () => {
    vi.mocked(login).mockResolvedValue(account('supervisor'));
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await submit();                               // selector defaults to trainee
    await waitFor(() => {
      const msgs = useNotificationStore.getState().notifications.map((n) => n.message);
      expect(msgs.join(' ')).toMatch(/switch the role selector to supervisor/i);
    });
    // the mismatch must leave the tab signed out, not half signed in
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('signs a trainee in and lands on the trainee dashboard', async () => {
    vi.mocked(login).mockResolvedValue(account('trainee'));
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await submit();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/trainee/dashboard'));
    expect(useAuthStore.getState().token).toBe('trainee-token');
  });

  it('signs a supervisor in and lands on the supervisor dashboard', async () => {
    vi.mocked(login).mockResolvedValue(account('supervisor'));
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await submit('Supervisor');
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/supervisor/dashboard'));
    expect(useAuthStore.getState().user?.role).toBe('supervisor');
  });

  it('reports a rejected login and stays signed out', async () => {
    vi.mocked(login).mockRejectedValue({ response: { data: { detail: 'bad credentials' } } });
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await submit();
    await waitFor(() => {
      const msgs = useNotificationStore.getState().notifications.map((n) => n.message);
      expect(msgs.join(' ')).toMatch(/login failed/i);
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('validates the email before calling the API at all', async () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email Address'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), 'x');
    await user.click(screen.getByRole('button', { name: /log in to canecoach/i }));
    expect(await screen.findByText(/valid email address/i)).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });
});
