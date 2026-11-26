const BASE = '/api/v1'
const TOKEN_KEY = 'fairground.token'

export class ApiError extends Error {
  constructor ({ status = 0, code = 'NETWORK_ERROR', message = 'Request failed', details = [] } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = Array.isArray(details) ? details : []
  }
}

const readStoredToken = () => {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

let token = readStoredToken()
let onUnauthorized = null

export const getToken = () => token

export const setToken = (next) => {
  token = next || null
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token)
    else window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage can be blocked (private mode); the in-memory token still works for this tab.
  }
}

export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn
}

const fallbackMessage = (status) => {
  if (status === 502 || status === 503 || status === 504) return 'The server is unavailable right now. Try again in a moment.'
  if (status >= 500) return 'The server hit an error.'
  if (status === 404) return 'Not found.'
  return `Request failed (${status}).`
}

/**
 * auth: 'auto' attaches the token when one exists (public endpoints that personalise),
 *       'required' attaches it, false never does (login/register).
 * A 401 only clears the session when a token was actually sent.
 */
export async function request (path, { method = 'GET', body, auth = 'auto', query } = {}) {
  const headers = { Accept: 'application/json' }
  const sentToken = auth !== false ? token : null
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`

  // Express leaves req.body undefined without a JSON body, and the strict body schemas reject
  // that, so mutating calls always send at least `{}`.
  const hasBody = method !== 'GET' && method !== 'HEAD'
  if (hasBody) headers['Content-Type'] = 'application/json'

  let url = BASE + path
  if (query) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
    }
    const qs = params.toString()
    if (qs) url += `?${qs}`
  }

  let res
  try {
    res = await fetch(url, { method, headers, body: hasBody ? JSON.stringify(body ?? {}) : undefined })
  } catch {
    throw new ApiError({ code: 'NETWORK_ERROR', message: 'Cannot reach the server. Check your connection.' })
  }

  let data = null
  const text = await res.text().catch(() => '')
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    if (res.status === 401 && sentToken) {
      setToken(null)
      if (onUnauthorized) onUnauthorized()
    }
    const err = data && data.error
    throw new ApiError({
      status: res.status,
      code: err?.code || `HTTP_${res.status}`,
      message: err?.message || fallbackMessage(res.status),
      details: err?.details
    })
  }

  if (data === null && text) {
    throw new ApiError({ status: res.status, code: 'BAD_RESPONSE', message: 'The server sent an unexpected response.' })
  }
  return data
}

export const api = {
  register: (username, password) => request('/auth/register', { method: 'POST', body: { username, password }, auth: false }),
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password }, auth: false }),
  me: () => request('/auth/me', { auth: 'required' }),

  wallet: () => request('/wallet', { auth: 'required' }),
  ledger: ({ limit = 20, beforeId } = {}) => request('/wallet/ledger', { auth: 'required', query: { limit, beforeId } }),
  faucet: () => request('/wallet/faucet', { method: 'POST', auth: 'required' }),

  games: () => request('/games'),

  crashState: () => request('/crash/state'),
  placeCrashBet: (body) => request('/crash/bets', { method: 'POST', body, auth: 'required' }),
  cashout: () => request('/crash/cashout', { method: 'POST', body: {}, auth: 'required' }),

  placeDiceBet: (body) => request('/dice/bets', { method: 'POST', body, auth: 'required' }),
  diceBets: ({ limit = 20 } = {}) => request('/dice/bets', { auth: 'required', query: { limit } }),
  diceSeed: () => request('/dice/seed', { auth: 'required' }),
  rotateDiceSeed: (body) => request('/dice/seed/rotate', { method: 'POST', body, auth: 'required' }),

  crashChain: () => request('/fairness/crash/chain', { auth: false }),
  crashRoundProof: (id) => request(`/fairness/crash/rounds/${encodeURIComponent(id)}`, { auth: false }),

  adminSettings: () => request('/admin/settings', { auth: 'required' }),
  updateAdminSetting: (game, body) => request(`/admin/settings/${encodeURIComponent(game)}`, { method: 'PATCH', body, auth: 'required' }),
  adminStats: () => request('/admin/stats', { auth: 'required' })
}
