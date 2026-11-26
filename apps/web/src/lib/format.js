const creditFormatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Money arrives as integer minor units (100 = 1.00 credit).
export const formatCredits = (minor) => {
  if (minor === null || minor === undefined || Number.isNaN(Number(minor))) return '—'
  return creditFormatter.format(Number(minor) / 100)
}

export const formatSignedCredits = (minor) => {
  const n = Number(minor)
  if (Number.isNaN(n)) return '—'
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${creditFormatter.format(Math.abs(n) / 100)}`
}

// Accepts "10", "10.5", "10.50". Returns minor units or null when the text is not a valid amount.
export const parseCredits = (text) => {
  const value = String(text ?? '').trim().replace(/,/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(value)) return null
  const x = Number(value)
  if (!Number.isFinite(x)) return null
  return Math.round(x * 100)
}

export const minorToInput = (minor) => (Number(minor) / 100).toFixed(2)

export const formatMultiplier = (m, digits = 2) => {
  if (m === null || m === undefined || Number.isNaN(Number(m))) return '—'
  return `${Number(m).toFixed(digits)}×`
}

export const formatPercent = (fraction, digits = 2) => {
  if (fraction === null || fraction === undefined || Number.isNaN(Number(fraction))) return '—'
  return `${(Number(fraction) * 100).toFixed(digits)}%`
}

export const formatTime = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export const formatDateTime = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export const shortId = (id) => {
  const s = String(id ?? '')
  return s.length > 12 ? `${s.slice(0, 8)}…` : s
}

export const crashTier = (point) => {
  if (point >= 10) return 'gold'
  if (point >= 2) return 'green'
  return 'low'
}
