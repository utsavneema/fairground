import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '../api/client.js'
import { ErrorNote, Loading, Notice, Stat } from '../components/ui.jsx'
import { formatCredits, formatMultiplier, formatSignedCredits, minorToInput, parseCredits } from '../lib/format.js'

const GAME_LABEL = { crash: 'Surge (crash)', dice: 'Dice' }
const CRASH_CONFIG_KEYS = ['bettingWindowMs', 'cooldownMs']

// Six decimals keeps 0.01% precision on the edge and absorbs float noise from the % conversion.
const edgeFraction = (x) => Number(Number(x).toFixed(6))

const toForm = (s) => ({
  enabled: Boolean(s.enabled),
  minBet: minorToInput(s.minBet),
  maxBet: minorToInput(s.maxBet),
  houseEdge: String(edgeFraction(Number(s.houseEdge) * 100)),
  bettingWindowMs: s.config?.bettingWindowMs !== undefined ? String(s.config.bettingWindowMs) : '',
  cooldownMs: s.config?.cooldownMs !== undefined ? String(s.config.cooldownMs) : ''
})

function buildPatch (setting, form) {
  const patch = {}
  if (form.enabled !== Boolean(setting.enabled)) patch.enabled = form.enabled

  const minBet = parseCredits(form.minBet)
  if (minBet === null) throw new ApiError({ message: 'Min bet must be an amount in credits.' })
  if (minBet !== Number(setting.minBet)) patch.minBet = minBet

  const maxBet = parseCredits(form.maxBet)
  if (maxBet === null) throw new ApiError({ message: 'Max bet must be an amount in credits.' })
  if (maxBet !== Number(setting.maxBet)) patch.maxBet = maxBet

  const pct = Number(form.houseEdge)
  if (form.houseEdge.trim() === '' || !Number.isFinite(pct)) throw new ApiError({ message: 'House edge must be a percentage, e.g. 1 for 1%.' })
  const edge = edgeFraction(pct / 100)
  if (edge !== edgeFraction(setting.houseEdge)) patch.houseEdge = edge

  if (setting.game === 'crash') {
    const changed = {}
    for (const key of CRASH_CONFIG_KEYS) {
      const text = form[key].trim()
      if (text === '') continue
      const value = Number(text)
      if (!Number.isInteger(value) || value < 0) throw new ApiError({ message: `${key} must be a whole number of milliseconds.` })
      if (value !== Number(setting.config?.[key])) changed[key] = value
    }
    // Send the whole config object so the result is right whether the server merges or replaces it.
    if (Object.keys(changed).length) patch.config = { ...(setting.config || {}), ...changed }
  }
  return patch
}

function SettingCard ({ setting, onSaved }) {
  const [form, setForm] = useState(() => toForm(setting))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  useEffect(() => { setForm(toForm(setting)) }, [setting])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    let patch
    try {
      patch = buildPatch(setting, form)
    } catch (err) {
      setError(err)
      return
    }
    if (!Object.keys(patch).length) {
      setMessage('Nothing changed.')
      return
    }
    setBusy(true)
    try {
      const res = await api.updateAdminSetting(setting.game, patch)
      onSaved(res.setting)
      setMessage(`Saved: ${Object.keys(patch).join(', ')}.`)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel setting-card" onSubmit={submit}>
      <div className="panel-head">
        <h2 className="panel-title">{GAME_LABEL[setting.game] || setting.game}</h2>
        <label className="switch">
          <input type="checkbox" checked={form.enabled} onChange={set('enabled')} />
          <span className="switch-track" aria-hidden="true" />
          <span className="small">{form.enabled ? 'Enabled' : 'Disabled'}</span>
        </label>
      </div>
      <div className="form-grid">
        <label className="field">
          <span className="field-label">Min bet (credits)</span>
          <input className="input mono" inputMode="decimal" value={form.minBet} onChange={set('minBet')} />
        </label>
        <label className="field">
          <span className="field-label">Max bet (credits)</span>
          <input className="input mono" inputMode="decimal" value={form.maxBet} onChange={set('maxBet')} />
        </label>
        <label className="field">
          <span className="field-label">House edge (%)</span>
          <input className="input mono" inputMode="decimal" value={form.houseEdge} onChange={set('houseEdge')} />
        </label>
        {setting.game === 'crash' && (
          <>
            <label className="field">
              <span className="field-label">Betting window (ms)</span>
              <input className="input mono" inputMode="numeric" value={form.bettingWindowMs} onChange={set('bettingWindowMs')} />
            </label>
            <label className="field">
              <span className="field-label">Cooldown (ms)</span>
              <input className="input mono" inputMode="numeric" value={form.cooldownMs} onChange={set('cooldownMs')} />
            </label>
          </>
        )}
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => { setForm(toForm(setting)); setError(null); setMessage(null) }} disabled={busy}>Reset</button>
      </div>
      <ErrorNote error={error} />
      <Notice tone="success">{message}</Notice>
    </form>
  )
}

const rtpOf = (g) => {
  const wagered = Number(g.wagered)
  return wagered > 0 ? `${((Number(g.paidOut) / wagered) * 100).toFixed(2)}%` : '—'
}

function StatsPanel ({ stats }) {
  return (
    <div className="stack">
      <div className="stats-cards">
        <div className="panel stat-card">
          <Stat label="Players" value={Number(stats.players ?? 0).toLocaleString('en-US')} />
        </div>
        <div className="panel stat-card">
          <Stat label="Surge rounds" value={Number(stats.crash?.rounds ?? 0).toLocaleString('en-US')} />
        </div>
        <div className="panel stat-card">
          <Stat
            label="Avg crash point"
            value={stats.crash?.avgCrashPoint === null || stats.crash?.avgCrashPoint === undefined ? '—' : formatMultiplier(Number(stats.crash.avgCrashPoint))}
          />
        </div>
      </div>
      <div className="stats-cards">
        {(stats.games || []).map((g) => (
          <div className="panel stat-card game-card" key={g.game}>
            <h3 className="panel-title">{GAME_LABEL[g.game] || g.game}</h3>
            <div className="stat-grid">
              <Stat label="Bets" value={Number(g.bets ?? 0).toLocaleString('en-US')} />
              <Stat label="Wagered" value={formatCredits(g.wagered)} />
              <Stat label="Paid out" value={formatCredits(g.paidOut)} />
              <Stat label="RTP" value={rtpOf(g)} />
              <Stat label="House profit" value={formatSignedCredits(g.profit)} tone={Number(g.profit) >= 0 ? 'win' : 'lose'} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AdminPage () {
  const [settings, setSettings] = useState(null)
  const [settingsError, setSettingsError] = useState(null)
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState(null)
  const [statsLoading, setStatsLoading] = useState(false)

  const loadSettings = useCallback(async () => {
    setSettingsError(null)
    try {
      const res = await api.adminSettings()
      setSettings(res.settings || [])
    } catch (err) {
      setSettingsError(err)
    }
  }, [])

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    setStatsError(null)
    try {
      setStats(await api.adminStats())
    } catch (err) {
      setStatsError(err)
    } finally {
      setStatsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
    loadStats()
  }, [loadSettings, loadStats])

  const onSaved = (updated) => {
    if (!updated) return
    setSettings((list) => (list || []).map((s) => (s.game === updated.game ? updated : s)))
  }

  return (
    <div className="page admin-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Admin</h1>
          <p className="muted">Game settings and house performance.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={loadStats} disabled={statsLoading}>
          {statsLoading ? 'Refreshing…' : 'Refresh stats'}
        </button>
      </div>

      <section>
        <h2 className="section-title">Stats</h2>
        <ErrorNote error={statsError} onRetry={loadStats} />
        {stats ? <StatsPanel stats={stats} /> : !statsError && <Loading />}
      </section>

      <section>
        <h2 className="section-title">Settings</h2>
        <ErrorNote error={settingsError} onRetry={loadSettings} />
        {!settings && !settingsError && <Loading />}
        <div className="settings-grid">
          {(settings || []).map((s) => <SettingCard key={s.game} setting={s} onSaved={onSaved} />)}
        </div>
      </section>
    </div>
  )
}
