// Supervisor portal (Fig 6) — linked-trainee list, live-monitor, validation review.
// CC-3 (Miaowei): list linked trainees. Sprint 3: live-monitor + 2-reviewer review.
import { useAuth } from '../auth/AuthContext'

export default function SupervisorHome() {
  const { signOut } = useAuth()

  return (
    <main className="page">
      <header>
        <h1>Supervisor</h1>
        <button onClick={signOut}>Log out</button>
      </header>

      <h2>My trainees</h2>
      {/* TODO (Miaowei, CC-3): fetch + render linked trainees; empty-state message. */}
      <p>No trainees loaded yet.</p>

      {/* TODO (Sprint 3): live-monitor session + feedback (CC-9); validation review (CC-19/20). */}
    </main>
  )
}
