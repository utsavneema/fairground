import { timeToReach } from '@fairground/fairness'
import { getGameSettings } from '#src/helpers/settings.helpers.js'
import { lockLatestRound } from '#src/helpers/crash.helpers.js'
import { OpenRoundService } from '#src/services/crash/openRound.service.js'
import { StartRoundService } from '#src/services/crash/startRound.service.js'
import { AutoCashoutService } from '#src/services/crash/autoCashout.service.js'
import { EndRoundService } from '#src/services/crash/endRound.service.js'

export const CRASH_QUEUE = 'crash-engine'
export const JOBS = { OPEN: 'open-round', START: 'start-round', AUTO: 'auto-cashout', END: 'end-round' }
const RETRY_OPEN_MS = 3000

const delayUntil = (epochMs) => Math.max(0, Math.round(epochMs - Date.now()))

/**
 * Deterministic job ids make every schedule call idempotent: BullMQ ignores an add() whose id
 * already exists, so the reconciler can re-run at any time without double-starting a round.
 */
export const createCrashEngine = ({ queue, createCtx }) => {
  const schedule = {
    open: (afterRoundId, delay) => queue.add(JOBS.OPEN, { afterRoundId }, { jobId: `open-after-${afterRoundId ?? 0}`, delay }),
    retryOpen: () => queue.add(JOBS.OPEN, { afterRoundId: null }, { jobId: `open-retry-${Date.now()}`, delay: RETRY_OPEN_MS }),
    start: (round) => queue.add(JOBS.START, { roundId: round.id }, { jobId: `start-${round.id}`, delay: delayUntil(Date.parse(round.betting_ends_at)) }),
    end: (round) => queue.add(JOBS.END, { roundId: round.id }, {
      jobId: `end-${round.id}`,
      delay: delayUntil(Date.parse(round.started_at) + timeToReach(round.crash_point))
    }),
    auto: (round, target) => queue.add(JOBS.AUTO, { roundId: round.id, target }, {
      jobId: `auto-${round.id}-${Math.round(target * 100)}`,
      delay: delayUntil(Date.parse(round.started_at) + timeToReach(target))
    })
  }

  const handlers = {
    [JOBS.OPEN]: async () => {
      const ctx = createCtx()
      const { round } = await OpenRoundService.run({}, ctx)
      if (!round) return schedule.retryOpen() // game disabled: check again shortly
      if (round.status === 'betting') await schedule.start(round)
    },
    [JOBS.START]: async ({ roundId }) => {
      const { round, autoTargets } = await StartRoundService.run({ roundId }, createCtx())
      if (!round) return
      await Promise.all(autoTargets.map((target) => schedule.auto(round, target)))
      await schedule.end(round)
    },
    [JOBS.AUTO]: async ({ roundId, target }) => {
      await AutoCashoutService.run({ roundId, target }, createCtx())
    },
    [JOBS.END]: async ({ roundId }) => {
      const ctx = createCtx()
      const { round } = await EndRoundService.run({ roundId }, ctx)
      if (!round) return
      const setting = await getGameSettings(ctx, 'crash')
      await schedule.open(round.id, setting.config.cooldownMs)
    }
  }

  const processJob = async (job) => {
    const handler = handlers[job.name]
    if (!handler) throw new Error(`Unknown crash job "${job.name}"`)
    return handler(job.data)
  }

  /** Looks at the latest round and makes sure the job that should come next exists. */
  const reconcile = async () => {
    const ctx = createCtx()
    const latest = await lockLatestRound(ctx, '')
    if (!latest) return schedule.open(null, 0)
    if (latest.status === 'betting') return schedule.start(latest)
    if (latest.status === 'running') return schedule.end(latest)
    const setting = await getGameSettings(ctx, 'crash')
    const dueAt = Date.parse(latest.crashed_at) + setting.config.cooldownMs
    return schedule.open(latest.id, delayUntil(dueAt))
  }

  return { processJob, reconcile, schedule }
}
