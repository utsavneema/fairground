import { AppError } from '#src/errors/app.error.js'

export const notFoundMiddleware = (req, res) => {
  res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: `No route for ${req.method} ${req.path}` } })
}

// Express 5 forwards rejected async handlers here, so controllers need no try/catch.
// eslint-disable-next-line no-unused-vars
export const errorMiddleware = (error, req, res, next) => {
  if (error instanceof AppError) {
    if (error.status >= 500) req.log?.error({ err: error, details: error.details }, error.message)
    return res.status(error.status).json({ error: error.toJSON() })
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } })
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' } })
  }
  req.log?.error({ err: error }, 'unhandled error')
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } })
}
