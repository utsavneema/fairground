import { Queue, Worker } from 'bullmq'
import { logger } from '#src/libs/logger.js'
import { pool } from '#src/libs/db.js'
import { redis, createRedisConnection } from '#src/libs/redis.js'
import { createContext } from '#src/libs/context.js'
import { CRASH_QUEUE, createCrashEngine } from '#src/engine/crashEngine.js'

const RECONCILE_EVERY_MS = 5000
const log = logger.child({ process: 'worker' })

const connection = createRedisConnection({ maxRetriesPerRequest: null })
const queue = new Queue(CRASH_QUEUE, {
  connection,
  defaultJobOptions: { removeOnComplete: { count: 500 }, removeOnFail: { count: 500 }, attempts: 3, backoff: { type: 'fixed', delay: 250 } }
})

const engine = createCrashEngine({ queue, createCtx: () => createContext({ log }) })

// Concurrency 1: round transitions are short, and serial processing keeps the timeline easy to reason about.
const worker = new Worker(CRASH_QUEUE, engine.processJob, { connection: createRedisConnection({ maxRetriesPerRequest: null }), concurrency: 1 })
worker.on('completed', (job) => log.debug({ job: job.name, data: job.data }, 'job done'))
worker.on('failed', (job, error) => log.error({ job: job?.name, data: job?.data, err: error }, 'job failed'))

// Recovers from restarts and lost jobs: on boot, then periodically.
const reconcile = () => engine.reconcile().catch((error) => log.error({ err: error }, 'reconcile failed'))
await reconcile()
const timer = setInterval(reconcile, RECONCILE_EVERY_MS)
log.info('crash engine worker started')

const shutdown = async (signal) => {
  log.info({ signal }, 'shutting down worker')
  clearInterval(timer)
  await worker.close()
  await queue.close()
  await pool.end()
  redis.disconnect()
  connection.disconnect()
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
