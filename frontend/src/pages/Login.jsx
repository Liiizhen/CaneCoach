// AuthGate — login / register (CC-1, CC-2). Audio-first: real screen-reader
// labels + announcements still TODO (Baole, CC-21).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login, register } from '../api'
import { useAuth } from '../auth/AuthContext'

export default function Login() {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('trainee')
  const [error, setError] = useState(null)
  const { signIn } = useAuth()
  const navigate = useNavigate()

  const goHome = (user) => navigate(user.role === 'supervisor' ? '/supervisor' : '/trainee')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    try {
      if (mode === 'register') {
        await register(email, password, role, fullName)
      }
      const result = await login(email, password)
      signIn(result)
      goHome(result.user)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <main className="page">
      <h1>CaneCoach</h1>
      <p>Remote cane-technique coaching.</p>

      <form onSubmit={handleSubmit} aria-label={mode}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {mode === 'register' && (
          <>
            <label>
              Full name
              <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label>
              Role
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="trainee">Trainee</option>
                <option value="supervisor">Supervisor</option>
              </select>
            </label>
          </>
        )}
        <button type="submit">{mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>

      {error && <p role="alert">{error}</p>}

      <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'Need an account? Register' : 'Have an account? Log in'}
      </button>
    </main>
  )
}
