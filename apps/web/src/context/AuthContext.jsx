import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { io } from 'socket.io-client'
import { api, getToken, setToken, setUnauthorizedHandler } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider ({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const locationRef = useRef(location)
  useEffect(() => { locationRef.current = location }, [location])

  const [token, setTokenState] = useState(getToken)
  const [user, setUser] = useState(null)
  const [balance, setBalance] = useState(null)
  const [status, setStatus] = useState(() => (getToken() ? 'loading' : 'ready'))

  const clearSession = useCallback(() => {
    setToken(null)
    setTokenState(null)
    setUser(null)
    setBalance(null)
    setStatus('ready')
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession()
      const from = locationRef.current
      if (from.pathname !== '/login') navigate('/login', { replace: true, state: { from, expired: true } })
    })
    return () => setUnauthorizedHandler(null)
  }, [clearSession, navigate])

  const loadMe = useCallback(async () => {
    const me = await api.me()
    setUser(me.user)
    setBalance(me.balance)
    return me
  }, [])

  // Restore a stored session once on boot.
  useEffect(() => {
    if (!getToken()) return
    let cancelled = false
    loadMe()
      .catch(() => {
        // 401 is already handled by the client; other failures leave the token so a reload can retry.
      })
      .finally(() => {
        if (!cancelled) setStatus('ready')
      })
    return () => { cancelled = true }
  }, [loadMe])

  // Live balance pushes. A fresh io() call per token gets a new handshake with the new auth.
  useEffect(() => {
    if (!token) return
    const socket = io('/user', { auth: { token } })
    const onBalance = (payload) => {
      if (payload && typeof payload.balance === 'number') setBalance(payload.balance)
    }
    socket.on('wallet:balance', onBalance)
    return () => {
      socket.off('wallet:balance', onBalance)
      socket.disconnect()
    }
  }, [token])

  const startSession = useCallback(async (result) => {
    setToken(result.token)
    setTokenState(result.token)
    setUser(result.user)
    // Login/register responses carry no balance, and wallet:balance only fires on change.
    try {
      await loadMe()
    } catch {
      // Balance stays unknown until the next push or refresh.
    }
    setStatus('ready')
    return result.user
  }, [loadMe])

  const login = useCallback(async (username, password) => startSession(await api.login(username, password)), [startSession])
  const register = useCallback(async (username, password) => startSession(await api.register(username, password)), [startSession])

  const logout = useCallback(() => {
    clearSession()
    navigate('/login', { replace: true })
  }, [clearSession, navigate])

  const refreshBalance = useCallback(async () => {
    try {
      const w = await api.wallet()
      setBalance(w.balance)
    } catch {
      // Non-critical; the socket push or the next action will correct it.
    }
  }, [])

  const value = useMemo(() => ({
    token,
    user,
    balance,
    status,
    isAdmin: user?.role === 'admin',
    login,
    register,
    logout,
    setBalance,
    refreshBalance
  }), [token, user, balance, status, login, register, logout, refreshBalance])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
