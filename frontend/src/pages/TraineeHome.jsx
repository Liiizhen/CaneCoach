// Trainee portal (Fig 6) — start a typed practice session (CC-5), then go live.
import { useNavigate } from 'react-router-dom'
import { createSession } from '../api'
import { useAuth } from '../auth/AuthContext'

export default function TraineeHome() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const start = async (taskType) => {
    const session = await createSession(user.id, taskType)
    navigate(`/trainee/session/${session.id}`)
  }

  return (
    <main className="page">
      <header>
        <h1>Trainee</h1>
        <button onClick={signOut}>Log out</button>
      </header>

      <h2>Start a practice session</h2>
      <button onClick={() => start('hand')}>Hand close-up (grip / rolling)</button>
      <button onClick={() => start('sweep')}>Sweep (width / speed)</button>

      {/* TODO (Baole): audio settings, session history, accessibility pass (CC-21). */}
    </main>
  )
}
