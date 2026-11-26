import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useCrashGame } from '../hooks/useCrashGame.js'
import SurgeCanvas from '../components/SurgeCanvas.jsx'
import CrashBetPanel from '../components/CrashBetPanel.jsx'
import CrashBetsTable from '../components/CrashBetsTable.jsx'
import CrashHistory from '../components/CrashHistory.jsx'
import { ErrorNote } from '../components/ui.jsx'
import { formatPercent } from '../lib/format.js'

const STATUS_LABEL = { betting: 'Betting open', running: 'Surging', crashed: 'Crashed' }

export default function SurgePage () {
  const { token, user } = useAuth()
  const game = useCrashGame({ token, username: user?.username })
  const { round, bets, myBet, history, settings, connected, loaded, error, offsetRef, refresh, applyMyBet } = game

  return (
    <div className="page surge-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Surge</h1>
          <p className="muted">Cash out before the line shorts out. Every crash point is fixed in advance by a public hash chain.</p>
        </div>
        <span className={`live-dot ${connected ? 'on' : 'off'}`}>{connected ? 'Live' : 'Reconnecting…'}</span>
      </div>

      <CrashHistory history={history} />

      {error && !loaded && <ErrorNote error={error} onRetry={refresh} />}

      <div className="surge-grid">
        <section className="panel stage">
          <div className="stage-head">
            <span className={`status-chip status-${round?.status || 'idle'}`}>{round ? STATUS_LABEL[round.status] || round.status : 'Idle'}</span>
            {round && <span className="muted small mono ellipsis">Round {round.chainPosition ?? round.id}</span>}
            {round && <span className="muted small hide-sm">House edge {formatPercent(round.houseEdge, 1)}</span>}
          </div>
          <SurgeCanvas round={round} offsetRef={offsetRef} bettingWindowMs={settings?.bettingWindowMs} />
          <div className="stage-foot">
            {round?.status === 'crashed'
              ? (
                <>
                  <span className="muted small ellipsis">Round id <code>{round.id}</code></span>
                  <Link className="link-accent small" to={`/fairness?round=${encodeURIComponent(round.id)}`}>Verify →</Link>
                </>
                )
              : <span className="muted small">The seed for this round is revealed when it crashes.</span>}
          </div>
        </section>

        <CrashBetPanel round={round} myBet={myBet} settings={settings} offsetRef={offsetRef} onBet={applyMyBet} />
      </div>

      <CrashBetsTable bets={bets} round={round} username={user?.username} />
    </div>
  )
}
