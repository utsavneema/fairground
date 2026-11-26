import { Redis } from 'ioredis'
import { config } from '#src/config/env.js'

export const createRedisConnection = (options = {}) => new Redis(config.REDIS_URL, options)

// General-purpose client: cache, rate-limit keys, socket emitter.
export const redis = createRedisConnection({ maxRetriesPerRequest: 3 })
