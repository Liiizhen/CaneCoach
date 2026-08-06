import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore } from './authStore';
import type { User } from '../types';

const supervisor: User = { id: 1, email: 's@x.com', full_name: 'Sup', role: 'supervisor' } as User;
const trainee: User = { id: 2, email: 't@x.com', full_name: 'Tra', role: 'trainee' } as User;

const persisted = (user: User | null, token: string | null) =>
  JSON.stringify({ state: { user, token, isAuthenticated: Boolean(token) }, version: 0 });

function fireStorage(newValue: string | null, key = 'auth-storage') {
  window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
}

describe('auth store cross-tab sync', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: supervisor, token: 'sup-token', isAuthenticated: true });
  });

  it('adopts an account signed in by another tab', () => {
    // Tabs share localStorage: without this the supervisor's pages stay on
    // screen while every request carries the trainee's token, and the first
    // supervisor-only action comes back "insufficient role".
    fireStorage(persisted(trainee, 'tra-token'));
    const s = useAuthStore.getState();
    expect(s.user?.role).toBe('trainee');
    expect(s.token).toBe('tra-token');
  });

  it('treats a sign-out in another tab as a sign-out here', () => {
    fireStorage(persisted(null, null));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('treats a corrupt value as a sign-out rather than trusting it', () => {
    fireStorage('not json');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('ignores writes to unrelated keys', () => {
    fireStorage(persisted(trainee, 'tra-token'), 'something-else');
    expect(useAuthStore.getState().user?.role).toBe('supervisor');
  });

  it('does nothing when the stored account is the one already loaded', () => {
    const before = useAuthStore.getState();
    fireStorage(persisted(supervisor, 'sup-token'));
    expect(useAuthStore.getState()).toEqual(before);
  });
});
