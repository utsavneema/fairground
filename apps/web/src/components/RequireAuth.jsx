import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { Loading } from './ui.jsx'

export default function RequireAuth ({ admin = false, children }) {
  const { user, status, isAdmin } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Loading>Restoring your session…</Loading>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (admin && !isAdmin) {
    return (
      <section className="page">
        <div className="panel empty">
          <h1>Admins only</h1>
          <p className="muted">This area needs the admin role. Log in as <code>admin</code> to see it.</p>
        </div>
      </section>
    )
  }
  return children
}
