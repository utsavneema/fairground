import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { ErrorNote, Loading, Notice } from '../components/ui.jsx'
import { formatCredits, formatDateTime, formatSignedCredits, shortId } from '../lib/format.js'

const KIND_LABEL = { signup_bonus: 'Signup bonus', faucet: 'Faucet', bet: 'Bet', win: 'Win' }
const PAGE_SIZE = 20

export default function WalletPage () {
  const { balance, setBalance } = useAuth()
  const [entries, setEntries] = useState([])
  const [nextBeforeId, setNextBeforeId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [ledgerError, setLedgerError] = useState(null)
  const [faucetBusy, setFaucetBusy] = useState(false)
  const [faucetError, setFaucetError] = useState(null)
  const [faucetMessage, setFaucetMessage] = useState(null)

  const loadFirst = useCallback(async () => {
    setLoading(true)
    setLedgerError(null)
    try {
      const res = await api.ledger({ limit: PAGE_SIZE })
      setEntries(res.entries || [])
      setNextBeforeId(res.nextBeforeId ?? null)
    } catch (err) {
      setLedgerError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadFirst() }, [loadFirst])

  const loadMore = async () => {
    if (nextBeforeId === null || nextBeforeId === undefined) return
    setLoadingMore(true)
    setLedgerError(null)
    try {
      const res = await api.ledger({ limit: PAGE_SIZE, beforeId: nextBeforeId })
      setEntries((prev) => {
        const seen = new Set(prev.map((e) => e.id))
        return [...prev, ...(res.entries || []).filter((e) => !seen.has(e.id))]
      })
      setNextBeforeId(res.nextBeforeId ?? null)
    } catch (err) {
      setLedgerError(err)
    } finally {
      setLoadingMore(false)
    }
  }

  const faucet = async () => {
    setFaucetBusy(true)
    setFaucetError(null)
    setFaucetMessage(null)
    try {
      const res = await api.faucet()
      if (typeof res.balance === 'number') setBalance(res.balance)
      setFaucetMessage(`+${formatCredits(res.credited)} credits added.`)
      loadFirst()
    } catch (err) {
      setFaucetError(err)
    } finally {
      setFaucetBusy(false)
    }
  }

  return (
    <div className="page wallet-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Wallet</h1>
          <p className="muted">Every balance change is an append-only ledger entry.</p>
        </div>
      </div>

      <section className="panel wallet-hero">
        <div>
          <div className="stat-label">Balance</div>
          <div className="wallet-balance mono">{formatCredits(balance)} <small>CR</small></div>
        </div>
        <div className="wallet-faucet">
          <button type="button" className="btn btn-primary" onClick={faucet} disabled={faucetBusy}>
            {faucetBusy ? 'Requesting…' : 'Top up from faucet'}
          </button>
          <span className="muted small">Available when your balance is under 100.00, once a minute.</span>
        </div>
        <div className="wallet-notes">
          <ErrorNote error={faucetError} />
          <Notice tone="success">{faucetMessage}</Notice>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Ledger</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadFirst} disabled={loading}>Refresh</button>
        </div>
        <ErrorNote error={ledgerError} onRetry={entries.length ? loadMore : loadFirst} />
        {loading && !entries.length
          ? <Loading />
          : entries.length === 0
            ? <p className="muted empty-row">No ledger entries yet.</p>
            : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Kind</th>
                        <th className="num">Amount</th>
                        <th className="num hide-sm">Balance after</th>
                        <th className="hide-sm">Reference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((e) => (
                        <tr key={e.id}>
                          <td className="muted small">{formatDateTime(e.createdAt)}</td>
                          <td><span className={`tag tag-${e.kind}`}>{KIND_LABEL[e.kind] || e.kind}</span></td>
                          <td className={`num mono ${e.amount > 0 ? 'text-win' : e.amount < 0 ? 'text-lose' : ''}`}>{formatSignedCredits(e.amount)}</td>
                          <td className="num mono hide-sm">{formatCredits(e.balanceAfter)}</td>
                          <td className="hide-sm muted small">
                            {e.refType ? <>{e.refType} <code title={e.refId ?? ''}>{shortId(e.refId)}</code></> : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {nextBeforeId !== null && nextBeforeId !== undefined && (
                  <div className="load-more">
                    <button type="button" className="btn btn-ghost" onClick={loadMore} disabled={loadingMore}>
                      {loadingMore ? 'Loading…' : 'Load more'}
                    </button>
                  </div>
                )}
              </>
              )}
      </section>
    </div>
  )
}
