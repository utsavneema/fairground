import { crashPointFromSeed } from '@fairground/fairness'
import { ServiceBase } from '#src/libs/serviceBase.js'
import { config } from '#src/config/env.js'
import { getGameSettings } from '#src/helpers/settings.helpers.js'
import { CRASH_NAMESPACE, createChain, getActiveChain, lockLatestRound } from '#src/helpers/crash.helpers.js'
import { toPublicRound } from '#src/helpers/dto.helpers.js'

const OPEN_ROUND_LOCK = 727101

/** Opens the next betting round. Idempotent: returns the open round if one already exists. */
export class OpenRoundService extends ServiceBase {
  static schema = { type: 'object', properties: {}, additionalProperties: false }
  static transactional = true

  async run () {
    const { db } = this.ctx
    await db.query('SELECT pg_advisory_xact_lock($1)', [OPEN_ROUND_LOCK])

    const latest = await lockLatestRound(this.ctx, '')
    if (latest && latest.status !== 'crashed') return { round: latest, created: false }

    const setting = await getGameSettings(this.ctx, 'crash')
    if (!setting.enabled) return { round: null, created: false, disabled: true }

    let chain = await getActiveChain(this.ctx)
    let position = 1
    if (chain) {
      const { rows } = await db.query('SELECT COALESCE(MAX(chain_position), 0) + 1 AS next FROM crash_rounds WHERE chain_id = $1', [chain.id])
      position = rows[0].next
    }
    if (!chain || position > chain.length) {
      chain = await createChain(this.ctx, config.CRASH_CHAIN_LENGTH)
      position = 1
    }

    const { rows: seedRows } = await db.query('SELECT seed FROM crash_seeds WHERE chain_id = $1 AND position = $2', [chain.id, position])
    const crashPoint = crashPointFromSeed(seedRows[0].seed, chain.salt, setting.houseEdge)
    const bettingEndsAt = new Date(this.ctx.now().getTime() + setting.config.bettingWindowMs).toISOString()

    const { rows } = await db.query(
      `INSERT INTO crash_rounds (chain_id, chain_position, status, house_edge, crash_point, betting_ends_at)
       VALUES ($1, $2, 'betting', $3, $4, $5) RETURNING *`,
      [chain.id, position, setting.houseEdge, crashPoint, bettingEndsAt]
    )
    const round = rows[0]
    this.ctx.afterCommit(() => this.ctx.emitter.broadcast(CRASH_NAMESPACE, 'round:betting', { round: toPublicRound(round), serverTime: Date.now() }))
    return { round, created: true }
  }
}
