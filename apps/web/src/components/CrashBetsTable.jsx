import { formatCredits, formatMultiplier } from '../lib/format.js'

const statusCell = (bet, roundStatus) => {
  if (bet.status === 'cashed_out') return <span className="text-win mono">{formatMultiplier(bet.cashoutMultiplier)}</span>
  if (bet.status === 'lost') return <span className="text-lose">Lost</span>
  return <span className="muted">{roundStatus === 'running' ? 'Riding' : 'Waiting'}</span>
}

export default function CrashBetsTable ({ bets, round, username }) {
  const sorted = [...bets].sort((a, b) => b.amount - a.amount)
  const total = bets.reduce((sum, b) => sum + (Number(b.amount) || 0), 0)

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title">Live bets</h2>
        <span className="muted small">
          {bets.length} {bets.length === 1 ? 'player' : 'players'} · <span className="mono">{formatCredits(total)}</span> CR
        </span>
      </div>
      {sorted.length === 0
        ? <p className="muted empty-row">No bets on this round yet.</p>
        : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th className="num">Bet</th>
                  <th className="num hide-sm">Auto</th>
                  <th className="num">Cash-out</th>
                  <th className="num">Payout</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((bet) => (
                  <tr key={bet.id} className={bet.username === username ? 'row-mine' : undefined}>
                    <td className="ellipsis">{bet.username}</td>
                    <td className="num mono">{formatCredits(bet.amount)}</td>
                    <td className="num mono hide-sm">{bet.autoCashout ? formatMultiplier(bet.autoCashout) : '—'}</td>
                    <td className="num">{statusCell(bet, round?.status)}</td>
                    <td className={`num mono ${bet.status === 'cashed_out' ? 'text-win' : ''}`}>
                      {bet.status === 'cashed_out' ? formatCredits(bet.payout) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
    </section>
  )
}
