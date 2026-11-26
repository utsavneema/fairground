import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { payoutFor } from '@fairground/fairness'
import { ApiError, api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useLiveMultiplier } from '../hooks/useLiveMultiplier.js'
import { formatCredits, formatMultiplier, minorToInput, parseCredits } from '../lib/format.js'
import { ErrorNote } from './ui.jsx'

const AUTO_MIN = 1.01
const AUTO_MAX = 1000000

export default function CrashBetPanel ({ round, myBet, settings, offsetRef, onBet }) {
  const { user, setBalance } = useAuth()
  const [amount, setAmount] = useState('10.00')
  const [auto, setAuto] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const live = useLiveMultiplier(round, offsetRef)

  const roundId = round?.id
  useEffect(() => { setError(null) }, [roundId])

  const status = round?.status
  const active = myBet && myBet.status === 'active'

  const placeBet = async (e) => {
    e.preventDefault()
    setError(null)
    const minor = parseCredits(amount)
    if (minor === null || minor <= 0) {
      setError(new ApiError({ message: 'Enter a bet in credits, for example 10.50.' }))
      return
    }
    const body = { amount: minor }
    const autoText = auto.trim()
    if (autoText) {
      const value = Number(autoText)
      if (!Number.isFinite(value) || value < AUTO_MIN || value > AUTO_MAX) {
        setError(new ApiError({ message: `Auto cash-out must be between ${AUTO_MIN.toFixed(2)}× and ${AUTO_MAX.toLocaleString('en-US')}×.` }))
        return
      }
      body.autoCashout = Math.round(value * 100) / 100
    }
    setBusy(true)
    try {
      const res = await api.placeCrashBet(body)
      onBet(res.bet)
      if (typeof res.balance === 'number') setBalance(res.balance)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const cashOut = async () => {
    setError(null)
    setBusy(true)
    try {
      const res = await api.cashout()
      onBet(res.bet)
      if (typeof res.balance === 'number') setBalance(res.balance)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  const scale = (factor) => {
    const minor = parseCredits(amount)
    if (minor === null) return
    let next = Math.max(1, Math.round(minor * factor))
    if (settings?.minBet) next = Math.max(settings.minBet, next)
    if (settings?.maxBet) next = Math.min(settings.maxBet, next)
    setAmount(minorToInput(next))
  }

  if (!user) {
    return (
      <aside className="panel bet-panel">
        <h2 className="panel-title">Place a bet</h2>
        <p className="muted">Watch the surge live, or log in to ride it with play credits.</p>
        <Link to="/login" state={{ from: { pathname: '/surge' } }} className="btn btn-primary btn-block">Log in to play</Link>
      </aside>
    )
  }

  if (settings && settings.enabled === false) {
    return (
      <aside className="panel bet-panel">
        <h2 className="panel-title">Place a bet</h2>
        <p className="muted">Surge is switched off by an admin right now.</p>
      </aside>
    )
  }

  let body
  if (status === 'running' && active) {
    const potential = payoutFor(myBet.amount, live)
    body = (
      <>
        <div className="bet-summary">
          <span className="muted">Your bet</span>
          <span className="mono">{formatCredits(myBet.amount)}</span>
          {myBet.autoCashout ? <span className="tag">auto {formatMultiplier(myBet.autoCashout)}</span> : null}
        </div>
        <button type="button" className="btn btn-cashout btn-block" onClick={cashOut} disabled={busy}>
          <span className="cashout-label">Cash out</span>
          <span className="cashout-value mono">{formatCredits(potential)}</span>
          <span className="cashout-mult mono">@ {formatMultiplier(live)}</span>
        </button>
      </>
    )
  } else if (myBet && myBet.status === 'cashed_out') {
    body = (
      <div className="bet-result bet-result-win">
        <div className="bet-result-title">Cashed out @ {formatMultiplier(myBet.cashoutMultiplier)}</div>
        <div className="mono bet-result-amount">+{formatCredits(myBet.payout)}</div>
        <div className="muted small">Bet {formatCredits(myBet.amount)} · next round opens after the crash</div>
      </div>
    )
  } else if (myBet && myBet.status === 'lost') {
    body = (
      <div className="bet-result bet-result-loss">
        <div className="bet-result-title">Crashed before you cashed out</div>
        <div className="mono bet-result-amount">−{formatCredits(myBet.amount)}</div>
        <div className="muted small">Betting reopens for the next round.</div>
      </div>
    )
  } else if (status === 'betting' && myBet) {
    body = (
      <div className="bet-result">
        <div className="bet-result-title">Bet locked in</div>
        <div className="mono bet-result-amount">{formatCredits(myBet.amount)}</div>
        <div className="muted small">
          {myBet.autoCashout ? `Auto cash-out at ${formatMultiplier(myBet.autoCashout)}. ` : ''}
          The Cash out button appears when the surge starts.
        </div>
      </div>
    )
  } else {
    const open = status === 'betting'
    body = (
      <form onSubmit={placeBet} className="form">
        <label className="field">
          <span className="field-label">Amount (credits)</span>
          <div className="input-group">
            <input
              className="input mono"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Bet amount in credits"
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => scale(0.5)}>½</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => scale(2)}>2×</button>
          </div>
          {settings && (
            <span className="field-hint">
              Min {formatCredits(settings.minBet)} · Max {formatCredits(settings.maxBet)}
            </span>
          )}
        </label>
        <label className="field">
          <span className="field-label">Auto cash-out (×, optional)</span>
          <input
            className="input mono"
            inputMode="decimal"
            placeholder="e.g. 2.00"
            value={auto}
            onChange={(e) => setAuto(e.target.value)}
            aria-label="Auto cash-out multiplier"
          />
        </label>
        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={!open || busy}>
          {open ? (busy ? 'Placing…' : 'Place bet') : status === 'running' ? 'Round in progress' : 'Waiting for next round'}
        </button>
        {!open && <p className="muted small">Bets open during the countdown before each surge.</p>}
      </form>
    )
  }

  return (
    <aside className="panel bet-panel">
      <h2 className="panel-title">{status === 'running' && active ? 'Ride the surge' : 'Place a bet'}</h2>
      {body}
      <ErrorNote error={error} />
    </aside>
  )
}
