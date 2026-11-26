import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { ErrorNote, Notice } from '../components/ui.jsx'

const DEMO_LOGINS = [
  { username: 'alice', password: 'password123' },
  { username: 'admin', password: 'admin12345' }
]

export default function LoginPage () {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const from = location.state?.from?.pathname && location.state.from.pathname !== '/login'
    ? `${location.state.from.pathname}${location.state.from.search || ''}`
    : '/surge'

  if (user) return <Navigate to={from} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const name = username.trim()
      if (mode === 'login') await login(name, password)
      else await register(name, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (next) => {
    setMode(next)
    setError(null)
  }

  return (
    <div className="page auth-page">
      <section className="panel auth-card">
        <div className="segmented" role="tablist" aria-label="Account">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>Log in</button>
          <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>Create account</button>
        </div>

        <h1 className="auth-title">{mode === 'login' ? 'Welcome back' : 'Get 1,000.00 play credits'}</h1>
        {location.state?.expired && <Notice tone="info">Your session ended. Log in again to keep playing.</Notice>}

        <form className="form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Username</span>
            <input className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <input
              className="input"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>
        <ErrorNote error={error} />

        <div className="demo-logins">
          <span className="muted small">Demo logins:</span>
          {DEMO_LOGINS.map((d) => (
            <button
              key={d.username}
              type="button"
              className="chip mono"
              onClick={() => { setMode('login'); setUsername(d.username); setPassword(d.password); setError(null) }}
            >
              {d.username} / {d.password}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
