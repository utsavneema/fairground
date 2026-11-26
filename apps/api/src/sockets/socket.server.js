import { Server } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { config } from '#src/config/env.js'
import { ajv } from '#src/libs/ajv.js'
import { createRedisConnection } from '#src/libs/redis.js'
import { userRoom } from '#src/libs/emitter.js'
import { verifyToken } from '#src/helpers/token.helpers.js'

const validateHandshake = ajv.compile({
  type: 'object',
  required: ['token'],
  properties: { token: { type: 'string', minLength: 10, maxLength: 2048 } }
})

/**
 * socket.io with the Redis adapter: events published by any process through
 * @socket.io/redis-emitter (the worker, other api instances) reach clients connected here.
 * Clients only listen; every action goes through validated REST endpoints.
 */
export const attachSocketServer = (httpServer) => {
  const pub = createRedisConnection()
  const sub = pub.duplicate()
  const io = new Server(httpServer, { cors: { origin: config.CORS_ORIGIN }, adapter: createAdapter(pub, sub) })

  io.of('/crash') // public broadcast namespace; must exist so the adapter routes emitter messages

  const user = io.of('/user')
  user.use((socket, next) => {
    const auth = { ...socket.handshake.auth }
    if (!validateHandshake(auth)) return next(new Error('UNAUTHORIZED'))
    try {
      socket.data.user = verifyToken(auth.token)
      next()
    } catch {
      next(new Error('UNAUTHORIZED'))
    }
  })
  user.on('connection', (socket) => socket.join(userRoom(socket.data.user.id)))

  return { io, close: async () => { await io.close(); pub.disconnect(); sub.disconnect() } }
}
