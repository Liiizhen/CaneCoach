import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '../types';
import api from '../lib/api';

interface AuthStore {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  setAuth: (user: User, token: string) => void;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
      logout: async () => {
        try {
          await api.post('/auth/logout');
        } catch {
          // ignore network/server errors — always clear local state
        }
        set({ user: null, token: null, isAuthenticated: false });
      },
      updateUser: (user) => set({ user }),
    }),
    { name: 'auth-storage' }
  )
);

// Tabs of the same origin share localStorage, so signing in as a second account
// in one tab replaces the token every other tab is sending. Without this the
// older tab keeps rendering the previous role's pages while its requests carry
// the new account's token — the supervisor's Trainees page stays on screen and
// linking a trainee comes back "insufficient role". React to the change instead:
// re-read the persisted state so ProtectedRoute redirects the stale tab to the
// dashboard the current account is actually allowed to see.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== 'auth-storage') return;
    const { user, token } = useAuthStore.getState();
    let next: { user: User | null; token: string | null } = { user: null, token: null };
    try {
      next = JSON.parse(e.newValue || '{}')?.state ?? next;
    } catch {
      // a corrupt value is treated as a sign-out, which is the safe reading
    }
    if (next.token === token && next.user?.id === user?.id) return;
    useAuthStore.setState({
      user: next.user ?? null,
      token: next.token ?? null,
      isAuthenticated: Boolean(next.token && next.user),
    });
  });
}
