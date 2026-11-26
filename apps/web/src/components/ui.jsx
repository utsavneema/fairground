export function ErrorNote ({ error, onRetry }) {
  if (!error) return null
  const details = Array.isArray(error.details) ? error.details : []
  return (
    <div className="note note-error" role="alert">
      <div className="note-row">
        <span>{error.message || 'Something went wrong.'}</span>
        {onRetry && <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>Retry</button>}
      </div>
      {details.length > 0 && (
        <ul className="note-details">
          {details.map((d, i) => (
            <li key={i}>
              {d.path ? <code>{d.location ? `${d.location}${d.path}` : d.path}</code> : null} {d.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Notice ({ children, tone = 'info' }) {
  if (!children) return null
  return <div className={`note note-${tone}`} role="status">{children}</div>
}

export function Check ({ ok, children }) {
  return (
    <span className={`check ${ok ? 'check-ok' : 'check-bad'}`}>
      <span aria-hidden="true">{ok ? '✓' : '✗'}</span>
      <span>{children}</span>
    </span>
  )
}

export function Hash ({ value, label }) {
  return (
    <div className="hash">
      {label && <div className="hash-label">{label}</div>}
      <code className="hash-value">{value ?? '—'}</code>
    </div>
  )
}

export function Loading ({ children = 'Loading…' }) {
  return <div className="loading"><span className="spinner" aria-hidden="true" />{children}</div>
}

export function Stat ({ label, value, tone }) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value mono">{value}</div>
    </div>
  )
}
