import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { sha256Hex, verifyCrashRound, verifyDiceRoll } from '@fairground/fairness'
import { api } from '../api/client.js'
import { Check, ErrorNote, Hash, Loading } from '../components/ui.jsx'
import { formatMultiplier, formatPercent } from '../lib/format.js'

const WALK_CHUNK = 2000

function ChainCard ({ chain, error, onRetry }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Active Surge chain</h2>
        {chain && <span className="muted small">chain <code>{chain.chainId}</code></span>}
      </div>
      <ErrorNote error={error} onRetry={onRetry} />
      {!chain && !error && <Loading />}
      {chain && (
        <div className="stack">
          <Hash label="Terminating hash (published before round 1)" value={chain.terminatingHash} />
          <Hash label="Public salt" value={chain.salt} />
          <div className="stats-row">
            <div className="stat"><div className="stat-label">Chain length</div><div className="stat-value mono">{Number(chain.length).toLocaleString('en-US')}</div></div>
            <div className="stat"><div className="stat-label">Rounds played</div><div className="stat-value mono">{Number(chain.roundsPlayed).toLocaleString('en-US')}</div></div>
          </div>
        </div>
      )}
    </section>
  )
}

// Hash the revealed seed repeatedly until it lands on the published terminating hash. Reaching it
// proves the seed belongs to the chain that was committed before any round was played.
function ChainWalk ({ seed, chain }) {
  const [state, setState] = useState(null)
  const cancelRef = useRef(false)

  useEffect(() => {
    cancelRef.current = false
    setState(null)
    return () => { cancelRef.current = true }
  }, [seed, chain?.terminatingHash])

  const run = () => {
    const limit = Number(chain.length) + 1
    let current = seed
    let steps = 0
    setState({ running: true, steps: 0 })
    const chunk = () => {
      if (cancelRef.current) return
      const end = Math.min(limit, steps + WALK_CHUNK)
      while (steps < end) {
        current = sha256Hex(current)
        steps++
        if (current === chain.terminatingHash) {
          setState({ running: false, ok: true, steps })
          return
        }
      }
      if (steps >= limit) {
        setState({ running: false, ok: false, steps })
        return
      }
      setState({ running: true, steps })
      setTimeout(chunk, 0)
    }
    setTimeout(chunk, 0)
  }

  if (!state) return <button type="button" className="btn btn-ghost btn-sm" onClick={run}>Walk the chain to the terminating hash</button>
  if (state.running) return <span className="muted small">Hashing… {state.steps.toLocaleString('en-US')} steps</span>
  return state.ok
    ? <Check ok>Reaches the published terminating hash after {state.steps.toLocaleString('en-US')} hashes</Check>
    : <Check ok={false}>Did not reach the terminating hash within {state.steps.toLocaleString('en-US')} hashes</Check>
}

function CrashVerifier ({ chain }) {
  const [params, setParams] = useSearchParams()
  const paramRound = params.get('round') || ''
  const [roundId, setRoundId] = useState(paramRound)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [proof, setProof] = useState(null)
  const [result, setResult] = useState(null)

  const verify = useCallback(async (id) => {
    const trimmed = String(id).trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    setProof(null)
    setResult(null)
    try {
      const data = await api.crashRoundProof(trimmed)
      setProof(data)
      setResult(verifyCrashRound({
        seed: data.seed,
        previousHash: data.previousHash,
        salt: data.salt,
        houseEdge: Number(data.houseEdge),
        crashPoint: Number(data.crashPoint)
      }))
    } catch (err) {
      if (err.status === 404) err.message = 'No crashed round with that id. Seeds are only published after a round crashes.'
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (paramRound) {
      setRoundId(paramRound)
      verify(paramRound)
    }
  }, [paramRound, verify])

  const submit = (e) => {
    e.preventDefault()
    const id = roundId.trim()
    if (!id) return
    if (id === paramRound) verify(id)
    else setParams({ round: id })
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Verify a Surge round</h2>
      </div>
      <form className="inline-form" onSubmit={submit}>
        <input
          className="input mono"
          placeholder="Round id"
          value={roundId}
          onChange={(e) => setRoundId(e.target.value)}
          spellCheck={false}
          aria-label="Round id"
        />
        <button type="submit" className="btn btn-primary" disabled={loading || !roundId.trim()}>{loading ? 'Checking…' : 'Verify'}</button>
      </form>
      <ErrorNote error={error} />
      {proof && result && (
        <div className="stack proof">
          <div className={`verdict ${result.valid ? 'ok' : 'bad'}`}>
            {result.valid ? '✓ Round verified' : '✗ Verification failed'}
          </div>
          <div className="compare">
            <div className="compare-cell">
              <div className="stat-label">Server crash point</div>
              <div className="stat-value mono">{formatMultiplier(Number(proof.crashPoint))}</div>
            </div>
            <div className="compare-cell">
              <div className="stat-label">Computed in your browser</div>
              <div className="stat-value mono">{formatMultiplier(result.computedCrashPoint)}</div>
            </div>
          </div>
          <Check ok={result.crashPointOk}>HMAC_SHA256(seed, salt) gives the same crash point</Check>
          <Check ok={result.chainOk}>sha256(seed) equals the previous hash in the chain</Check>
          <Hash label="Revealed seed" value={proof.seed} />
          <Hash label="sha256(seed), computed" value={sha256Hex(proof.seed || '')} />
          <Hash label="Previous hash (server)" value={proof.previousHash} />
          <Hash label="Salt" value={proof.salt} />
          <div className="revealed-meta small">
            <span>Round <code>{proof.roundId}</code></span>
            <span>Chain <code>{proof.chainId}</code> · position <code>{proof.chainPosition}</code></span>
            <span>House edge <code>{formatPercent(Number(proof.houseEdge), 2)}</code></span>
          </div>
          {chain && String(chain.chainId) === String(proof.chainId) && proof.seed && (
            <ChainWalk seed={proof.seed} chain={chain} />
          )}
        </div>
      )}
    </section>
  )
}

function DiceVerifier () {
  const [form, setForm] = useState({ serverSeed: '', serverSeedHash: '', clientSeed: '', nonce: '', roll: '' })
  const [result, setResult] = useState(null)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    const rollText = form.roll.trim()
    const r = verifyDiceRoll({
      serverSeed: form.serverSeed.trim(),
      serverSeedHash: form.serverSeedHash.trim().toLowerCase(),
      clientSeed: form.clientSeed,
      nonce: Number(form.nonce),
      roll: rollText ? Number(rollText) : NaN
    })
    setResult({ ...r, hasRoll: rollText !== '' })
  }

  const ready = form.serverSeed.trim() && form.nonce.trim() !== '' && Number.isInteger(Number(form.nonce))

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Verify a dice roll</h2>
        <span className="muted small">runs entirely in your browser</span>
      </div>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Server seed (revealed)</span>
          <input className="input mono" value={form.serverSeed} onChange={set('serverSeed')} spellCheck={false} />
        </label>
        <label className="field">
          <span className="field-label">Server seed hash (shown before betting)</span>
          <input className="input mono" value={form.serverSeedHash} onChange={set('serverSeedHash')} spellCheck={false} />
        </label>
        <div className="form-row">
          <label className="field">
            <span className="field-label">Client seed</span>
            <input className="input mono" value={form.clientSeed} onChange={set('clientSeed')} spellCheck={false} />
          </label>
          <label className="field field-narrow">
            <span className="field-label">Nonce</span>
            <input className="input mono" inputMode="numeric" value={form.nonce} onChange={set('nonce')} />
          </label>
          <label className="field field-narrow">
            <span className="field-label">Roll</span>
            <input className="input mono" inputMode="decimal" placeholder="e.g. 42.17" value={form.roll} onChange={set('roll')} />
          </label>
        </div>
        <button type="submit" className="btn btn-secondary" disabled={!ready}>Verify roll</button>
      </form>
      {result && (
        <div className="stack proof">
          <div className="compare">
            <div className="compare-cell">
              <div className="stat-label">Computed roll</div>
              <div className="stat-value mono">{result.computedRoll.toFixed(2)}</div>
            </div>
            {result.hasRoll && (
              <div className="compare-cell">
                <div className="stat-label">Reported roll</div>
                <div className="stat-value mono">{Number(form.roll).toFixed(2)}</div>
              </div>
            )}
          </div>
          <Check ok={result.hashOk}>sha256(server seed) matches the hash</Check>
          {result.hasRoll && <Check ok={result.rollOk}>HMAC_SHA256(server seed, "client seed:nonce") gives the reported roll</Check>}
        </div>
      )}
    </section>
  )
}

export default function FairnessPage () {
  const [chain, setChain] = useState(null)
  const [chainError, setChainError] = useState(null)

  const loadChain = useCallback(async () => {
    setChainError(null)
    try {
      setChain(await api.crashChain())
    } catch (err) {
      setChainError(err)
    }
  }, [])

  useEffect(() => { loadChain() }, [loadChain])

  return (
    <div className="page fairness-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Provably fair</h1>
          <p className="muted">Check any result yourself, with the same code the server runs.</p>
        </div>
      </div>

      <section className="panel explainer">
        <p>
          Surge results come from a hash chain: the server generated a secret, hashed it thousands of times, and published the last hash before the first round was played.
          Rounds walk that chain backwards, so each revealed seed hashes to the one before it, and every crash point was fixed in advance.
          Dice uses commit and reveal: you see a hash of the server seed before you bet, you can choose your own client seed, and rotating reveals the old server seed.
          Each roll is HMAC_SHA256(serverSeed, &quot;clientSeed:nonce&quot;), so you can recompute every past roll below.
        </p>
      </section>

      <div className="fairness-grid">
        <div className="stack">
          <CrashVerifier chain={chain} />
          <ChainCard chain={chain} error={chainError} onRetry={loadChain} />
        </div>
        <DiceVerifier />
      </div>
    </div>
  )
}
