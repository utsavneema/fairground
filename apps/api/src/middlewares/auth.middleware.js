import { errors } from '#src/errors/app.error.js'
import { verifyToken } from '#src/helpers/token.helpers.js'

const readBearer = (req) => {
  const header = req.headers.authorization ?? ''
  const [scheme, token] = header.split(' ')
  return scheme === 'Bearer' && token ? token : null
}

export const authenticate = ({ optional = false } = {}) => function authenticateMiddleware (req, res, next) {
  const token = readBearer(req)
  if (!token) return optional ? next() : next(errors.unauthorized())
  try {
    req.user = verifyToken(token)
    next()
  } catch {
    next(errors.unauthorized('Session expired or invalid, please log in again'))
  }
}

export const requireRole = (role) => function requireRoleMiddleware (req, res, next) {
  if (req.user?.role !== role) return next(errors.forbidden())
  next()
}
