import { Emitter } from '@socket.io/redis-emitter'
import { redis } from '#src/libs/redis.js'

// Any process (api or worker) publishes through Redis; the api's socket.io redis adapter fans the
// message out to connected clients. The worker never holds socket connections itself.
const socketEmitter = new Emitter(redis)

export const emitter = {
  broadcast: (namespace, event, payload) => socketEmitter.of(namespace).emit(event, payload),
  toRoom: (namespace, room, event, payload) => socketEmitter.of(namespace).to(room).emit(event, payload)
}

export const userRoom = (userId) => `user:${userId}`
