import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DICE_MAX_TARGET,
  DICE_MIN_TARGET,
  diceMultiplier,
  diceWinChance,
  payoutFor,
  sha256Hex,
  verifyDiceRoll
} from '@fairground/fairness'
import { ApiError, api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { Check, ErrorNote, Hash, Loading, Stat } from '../components/ui.jsx'
import { formatCredits, formatDateTime, formatMultiplier, formatPercent, minorToInput, parseCredits } from '../lib/format.js'

const MIN_ROLL_ANIMATION_MS = 550

const randomClientSeed = () => {
  const bytes = new Uint8Array(8)
  window.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function DiceTrack ({ target, direction, roll, won, onTarget }) {
  const winStart = direction === 'under' ? 0 : target
  const winEnd = direction === 'under' ? target : 100
  const style = {
    '--win-start': `${winStart}%`,
    '--win-end': `${winEnd}%`
  }
  return (
    <div className="dice-track" style={style}>
      <div className="dice-track-scale mono" aria-hidden="true">
        <span>0</span><span>25</span><span>50</span><span>75</span><span>100</span>
      </div>
      <div className="dice-track-rail">
        {roll !== null && (
          <div className={`dice-marker ${won === null ? '' : won ? 'won' : 'lost'}`} style={{ left: `${Math.min(99.99, roll)}%` }}>
            <span className="mono">{roll.toFixed(2)}</span>
          </div>
        )}
        <input
          type="range"
          className="dice-range"
          min={DICE_MIN_TARGET}
          max={DICE_MAX_TARGET}
          step={1}
          value={target}
          onChange={(e) => onTarget(Number(e.target.value))}
          aria-label="Target"
        />
      </div>
    </div>
  )
}

function SeedsPanel ({ seed, onRotated, onError }) {
  const [clientSeed, setClientSeed] = useState('')
  const [busy, setBusy] = useState(false)
  const [revealed, setRevealed] = useState(null)
  const [error, setError] = useState(null)

  const currentClientSeed = seed?.clientSeed
  useEffect(() => {
    if (currentClientSeed !== undefined) setClientSeed(currentClientSeed ?? '')
  }, [currentClientSeed])

  const rotate = async () => {
    setBusy(true)
    setError(null)
    const next = clientSeed.trim()
    const body = next && next !== seed?.clientSeed ? { clientSeed: next } : {}
    try {
      const res = await api.rotateDiceSeed(body)
      setRevealed(res.revealed)
      onRotated(res.current)
    } catch (err) {
      setError(err)
      onError?.(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Seeds</h2>
        <span className="muted small">commit → play → reveal</span>
      </div>
      {!seed
        ? <Loading />
        : (
          <div className="stack">
            <Hash label="Current server seed hash (commitment)" value={seed.serverSeedHash} />
            <div className="seed-grid">
              <label className="field">
                <span className="field-label">Client seed (applied when you rotate)</span>
                <div className="input-group">
                  <input className="input mono" value={clientSeed} onChange={(e) => setClientSeed(e.target.value)} spellCheck={false} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClientSeed(randomClientSeed())}>Random</button>
                </div>
              </label>
              <div className="field">
                <span className="field-label">Nonce</span>
                <div className="mono seed-nonce">{seed.nonce}</div>
              </div>
            </div>
            <button type="button" className="btn btn-secondary" onClick={rotate} disabled={busy}>
              {busy ? 'Rotating…' : 'Rotate seed & reveal'}
            </button>
            <ErrorNote error={error} />
            {revealed && (
              <div className="revealed">
                <div className="revealed-title">Previous seed revealed</div>
                <Hash label="Server seed" value={revealed.serverSeed} />
                <Hash label="Its hash (what you were shown)" value={revealed.serverSeedHash} />
                <div className="revealed-meta small">
                  <span>Client seed <code>{revealed.clientSeed}</code></span>
                  <span>Last nonce <code className="mono">{revealed.lastNonce ?? '—'}</code></span>
                </div>
                <Check ok={sha256Hex(revealed.serverSeed || '') === revealed.serverSeedHash}>
                  sha256(server seed) matches the commitment
                </Check>
              </div>
            )}
          </div>
          )}
    </section>
  )
}

function DiceHistory ({ bets, loading, error, onRetry }) {
  const [checks, setChecks] = useState({})

  const verify = (bet) => {
    const result = verifyDiceRoll({
      serverSeed: bet.serverSeed,
      serverSeedHash: bet.serverSeedHash,
      clientSeed: bet.clientSeed,
      nonce: Number(bet.nonce),
      roll: Number(bet.roll)
    })
    setChecks((c) => ({ ...c, [bet.id]: result }))
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Your recent rolls</h2>
        <span className="muted small">Seeds are revealed after you rotate</span>
      </div>
      <ErrorNote error={error} onRetry={onRetry} />
      {loading && !bets.length
        ? <Loading />
        : bets.length === 0
          ? <p className="muted empty-row">No rolls yet.</p>
          : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="hide-sm">Time</th>
                    <th className="num">Bet</th>
                    <th>Target</th>
                    <th className="num">Roll</th>
                    <th className="num hide-sm">Multi</th>
                    <th className="num">Payout</th>
                    <th>Proof</th>
                  </tr>
                </thead>
                <tbody>
                  {bets.map((bet) => {
                    const check = checks[bet.id]
                    return (
                      <tr key={bet.id}>
                        <td className="hide-sm muted small">{formatDateTime(bet.createdAt)}</td>
                        <td className="num mono">{formatCredits(bet.amount)}</td>
                        <td className="mono">{bet.direction === 'under' ? '<' : '>'} {bet.target}</td>
                        <td className={`num mono ${bet.won ? 'text-win' : 'text-lose'}`}>{Number(bet.roll).toFixed(2)}</td>
                        <td className="num mono hide-sm">{formatMultiplier(bet.multiplier, 4)}</td>
                        <td className={`num mono ${bet.won ? 'text-win' : 'muted'}`}>{bet.won ? formatCredits(bet.payout) : '0.00'}</td>
                        <td>
                          {check
                            ? <Check ok={check.valid}>{check.valid ? 'Verified' : `Got ${check.computedRoll.toFixed(2)}`}</Check>
                            : bet.serverSeed
                              ? <button type="button" className="btn btn-ghost btn-xs" onClick={() => verify(bet)}>Verify</button>
                              : <span className="tag" title="Rotate your seed to reveal the server seed for this roll">hidden</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            )}
    </section>
  )
}

export default function DicePage () {
  const { setBalance } = useAuth()
  const [game, setGame] = useState(null)
  const [gameError, setGameError] = useState(null)
  const [seed, setSeed] = useState(null)
  const [bets, setBets] = useState([])
  const [betsLoading, setBetsLoading] = useState(true)
  const [betsError, setBetsError] = useState(null)

  const [target, setTarget] = useState(50)
  const [direction, setDirection] = useState('under')
  const [amount, setAmount] = useState('10.00')
  const [rolling, setRolling] = useState(false)
  const [displayRoll, setDisplayRoll] = useState(null)
  const [last, setLast] = useState(null)
  const [error, setError] = useState(null)
  const spinRef = useRef(0)

  const loadGames = useCallback(async () => {
    setGameError(null)
    try {
      const res = await api.games()
      const dice = (res.games || []).find((g) => g.game === 'dice')
      if (!dice) throw new ApiError({ message: 'Dice is not configured on the server.' })
      setGame(dice)
    } catch (err) {
      setGameError(err)
    }
  }, [])

  const loadSeed = useCallback(async () => {
    try {
      setSeed(await api.diceSeed())
    } catch (err) {
      setGameError(err)
    }
  }, [])

  const loadBets = useCallback(async () => {
    setBetsLoading(true)
    setBetsError(null)
    try {
      const res = await api.diceBets({ limit: 20 })
      setBets(res.bets || [])
    } catch (err) {
      setBetsError(err)
    } finally {
      setBetsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGames()
    loadSeed()
    loadBets()
  }, [loadGames, loadSeed, loadBets])

  useEffect(() => () => clearInterval(spinRef.current), [])

  const houseEdge = game?.houseEdge
  const chance = diceWinChance(target, direction)
  const multiplier = typeof houseEdge === 'number' ? diceMultiplier(target, direction, houseEdge) : null
  const amountMinor = parseCredits(amount)
  const payoutOnWin = multiplier !== null && amountMinor !== null ? payoutFor(amountMinor, multiplier) : null

  const roll = async (e) => {
    e.preventDefault()
    setError(null)
    if (amountMinor === null || amountMinor <= 0) {
      setError(new ApiError({ message: 'Enter a bet in credits, for example 10.50.' }))
      return
    }
    setRolling(true)
    setLast(null)
    const started = Date.now()
    clearInterval(spinRef.current)
    spinRef.current = setInterval(() => setDisplayRoll(Math.floor(Math.random() * 10000) / 100), 45)
    try {
      const res = await api.placeDiceBet({ amount: amountMinor, target, direction })
      const wait = MIN_ROLL_ANIMATION_MS - (Date.now() - started)
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
      clearInterval(spinRef.current)
      setDisplayRoll(res.bet.roll)
      setLast(res.bet)
      if (typeof res.balance === 'number') setBalance(res.balance)
      setBets((prev) => [{ ...res.bet, serverSeed: null }, ...prev.filter((b) => b.id !== res.bet.id)].slice(0, 50))
      loadSeed()
    } catch (err) {
      clearInterval(spinRef.current)
      setDisplayRoll(last ? last.roll : null)
      setError(err)
    } finally {
      setRolling(false)
    }
  }

  const scale = (factor) => {
    if (amountMinor === null) return
    let next = Math.max(1, Math.round(amountMinor * factor))
    if (game?.minBet) next = Math.max(game.minBet, next)
    if (game?.maxBet) next = Math.min(game.maxBet, next)
    setAmount(minorToInput(next))
  }

  const won = rolling || !last ? null : last.won
  const disabled = rolling || !game || game.enabled === false

  return (
    <div className="page dice-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Dice</h1>
          <p className="muted">Roll 0.00–99.99. Pick a target and a side; the multiplier pays exactly for the odds, minus the house edge.</p>
        </div>
      </div>

      <ErrorNote error={gameError} onRetry={() => { loadGames(); loadSeed() }} />
      {game && game.enabled === false && <div className="note note-info">Dice is switched off by an admin right now.</div>}

      <div className="dice-grid">
        <section className="panel dice-play">
          <div className={`dice-result ${won === null ? '' : won ? 'won' : 'lost'} ${rolling ? 'rolling' : ''}`} aria-live="polite">
            <div className="dice-result-roll mono">{displayRoll === null ? '--.--' : displayRoll.toFixed(2)}</div>
            <div className="dice-result-label">
              {rolling
                ? 'Rolling…'
                : last
                  ? last.won ? `Win · +${formatCredits(last.payout)} CR` : `Lose · needed ${last.direction} ${last.target}`
                  : `Roll ${direction} ${target} to win`}
            </div>
          </div>

          <DiceTrack target={target} direction={direction} roll={displayRoll} won={won} onTarget={setTarget} />

          <div className="segmented" role="group" aria-label="Direction">
            <button type="button" className={direction === 'under' ? 'active' : ''} onClick={() => setDirection('under')}>
              Roll under <span className="mono">{target}</span>
            </button>
            <button type="button" className={direction === 'over' ? 'active' : ''} onClick={() => setDirection('over')}>
              Roll over <span className="mono">{target}</span>
            </button>
          </div>

          <div className="stats-row">
            <Stat label="Win chance" value={formatPercent(chance)} />
            <Stat label="Multiplier" value={multiplier === null ? '—' : formatMultiplier(multiplier, 4)} />
            <Stat label="Payout on win" value={payoutOnWin === null ? '—' : formatCredits(payoutOnWin)} tone="win" />
          </div>

          <form className="form dice-form" onSubmit={roll}>
            <label className="field">
              <span className="field-label">Amount (credits)</span>
              <div className="input-group">
                <input className="input mono" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Bet amount in credits" />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => scale(0.5)}>½</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => scale(2)}>2×</button>
              </div>
              {game && <span className="field-hint">Min {formatCredits(game.minBet)} · Max {formatCredits(game.maxBet)} · House edge {formatPercent(game.houseEdge, 1)}</span>}
            </label>
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={disabled}>
              {rolling ? 'Rolling…' : 'Roll'}
            </button>
          </form>
          <ErrorNote error={error} />
        </section>

        <SeedsPanel
          seed={seed}
          onRotated={(current) => {
            setSeed(current)
            loadBets()
          }}
        />
      </div>

      <DiceHistory bets={bets} loading={betsLoading} error={betsError} onRetry={loadBets} />
    </div>
  )
}
