import { useNavigate } from 'react-router'
import { crashTier, formatMultiplier } from '../lib/format.js'

export default function CrashHistory ({ history }) {
  const navigate = useNavigate()
  if (!history.length) return <div className="history history-empty muted small">No finished rounds yet.</div>

  return (
    <div className="history" role="list" aria-label="Recent crash points">
      {history.map((h) => (
        <button
          key={h.id}
          type="button"
          role="listitem"
          className={`history-pill tier-${crashTier(h.crashPoint)}`}
          title="Verify this round"
          onClick={() => navigate(`/fairness?round=${encodeURIComponent(h.id)}`)}
        >
          {formatMultiplier(h.crashPoint)}
        </button>
      ))}
    </div>
  )
}
