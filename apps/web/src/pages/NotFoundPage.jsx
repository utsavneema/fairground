import { Link } from 'react-router'

export default function NotFoundPage () {
  return (
    <div className="page">
      <section className="panel empty">
        <h1>Nothing here</h1>
        <p className="muted">That page does not exist.</p>
        <Link to="/surge" className="btn btn-primary">Back to Surge</Link>
      </section>
    </div>
  )
}
