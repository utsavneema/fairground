import jwt from 'jsonwebtoken'
import { config } from '#src/config/env.js'

export const signToken = (user) => jwt.sign(
  { sub: user.id, username: user.username, role: user.role },
  config.JWT_SECRET,
  { expiresIn: config.JWT_EXPIRES_IN, algorithm: 'HS256' }
)

export const verifyToken = (token) => {
  const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] })
  return { id: payload.sub, username: payload.username, role: payload.role }
}
