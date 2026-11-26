import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { formatCredits } from '../lib/format.js'

const navClass = ({ isActive }) => `nav-link${isActive ? ' active' : ''}`

export default function Layout () {
  const { user, balance, isAdmin, logout } = useAuth()

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/surge" className="brand" aria-label="Fairground home">
            <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
              <rect width="32" height="32" rx="8" />
              <path d="M5 25 L12 19 L16 21 L27 6" />
            </svg>
            <span>Fairground</span>
          </Link>

          <nav className="nav" aria-label="Main">
            <NavLink to="/surge" className={navClass}>Surge</NavLink>
            <NavLink to="/dice" className={navClass}>Dice</NavLink>
            <NavLink to="/fairness" className={navClass}>Fairness</NavLink>
            <NavLink to="/wallet" className={navClass}>Wallet</NavLink>
            {isAdmin && <NavLink to="/admin" className={navClass}>Admin</NavLink>}
          </nav>

          <div className="account">
            {user
              ? (
                <>
                  <Link to="/wallet" className="balance-pill" title="Balance">
                    <span className="mono">{formatCredits(balance)}</span>
                    <small>CR</small>
                  </Link>
                  <span className="username" title={user.username}>{user.username}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>Log out</button>
                </>
                )
              : <Link to="/login" className="btn btn-primary btn-sm">Log in</Link>}
          </div>
        </div>
        <div className="playmoney">Play money only — no real money</div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <footer className="footer">
        Fairground is a provably-fair demo. Credits have no value and cannot be bought or withdrawn.
      </footer>
    </div>
  )
}
