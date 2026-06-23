// App shell — role-gated router (proposal Fig 6).
// AuthGate -> trainee portal | supervisor portal.
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import Login from './pages/Login'
import TraineeHome from './pages/TraineeHome'
import SupervisorHome from './pages/SupervisorHome'
import LiveSession from './pages/LiveSession'

// Route guard: redirects to login if no user, or if role not allowed.
function RequireRole({ role, children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/trainee" element={<RequireRole role="trainee"><TraineeHome /></RequireRole>} />
          <Route path="/trainee/session/:id" element={<RequireRole role="trainee"><LiveSession /></RequireRole>} />
          <Route path="/supervisor" element={<RequireRole role="supervisor"><SupervisorHome /></RequireRole>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
