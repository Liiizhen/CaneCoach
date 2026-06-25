// Shared API client. Same-origin '/api' in dev (vite proxy) and prod (nginx proxy).
const API_BASE = import.meta.env.VITE_API_URL ?? ''

async function request(path, options = {}) {
  const token = localStorage.getItem('token')
  const res = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || `Request failed (${res.status})`)
  }
  return res.json()
}

export const register = (email, password, role, fullName) =>
  request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, role, full_name: fullName || null }),
  })

export const login = (email, password) =>
  request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })

export const createSession = (taskType) =>
  request('/sessions', { method: 'POST', body: JSON.stringify({ task_type: taskType }) })
