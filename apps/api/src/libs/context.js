import { pool } from '#src/libs/db.js'
import { redis } from '#src/libs/redis.js'
import { emitter } from '#src/libs/emitter.js'
import { logger } from '#src/libs/logger.js'

/**
 * Everything a service may touch. `now` is injectable so tests can drive game time, and
 * `afterCommit` outside a transaction simply runs the hook on the next tick.
 */
export const createContext = (overrides = {}) => {
  const log = overrides.log ?? logger
  return {
    db: pool,
    redis,
    emitter,
    log,
    now: () => new Date(),
    inTransaction: false,
    afterCommit: (hook) => {
      Promise.resolve().then(hook).catch((error) => log.error({ err: error }, 'afterCommit hook failed'))
    },
    ...overrides
  }
}
