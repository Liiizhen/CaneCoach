import axios from 'axios';

const api = axios.create({
  baseURL: '/api', // import.meta.env.VITE_API_URL || 'http://localhost:5001/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const stored = localStorage.getItem('auth-storage');
  if (stored) {
    try {
      const { state } = JSON.parse(stored);
      if (state.token) {
        config.headers.Authorization = `Bearer ${state.token}`;
      }
    } catch {}
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthRequest = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/register') || error.config?.url?.includes('/auth/logout');
    if (error.response?.status === 401 && !isAuthRequest) {
      localStorage.removeItem('auth-storage');
      window.location.href = '/login';
    }
    // "insufficient role" means this tab is showing pages the signed-in account
    // cannot use — normally because another tab signed in as a different role
    // and replaced the shared token. Showing the raw error strands the user on
    // a page they can never make work, so send them to their own dashboard.
    if (error.response?.status === 403 && error.response?.data?.detail === 'insufficient role') {
      let role: string | undefined;
      try {
        role = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.user?.role;
      } catch { /* fall through to the trainee dashboard */ }
      const home = role === 'supervisor' ? '/supervisor/dashboard' : '/trainee/dashboard';
      if (window.location.pathname !== home) window.location.href = home;
    }
    return Promise.reject(error);
  }
);

export default api;
