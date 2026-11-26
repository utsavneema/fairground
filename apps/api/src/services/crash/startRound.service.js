import { ServiceBase } from '#src/libs/serviceBase.js'
import { CRASH_NAMESPACE } from '#src/helpers/crash.helpers.js'
import { toPublicRound } from '#src/helpers/dto.helpers.js'

/** betting → running. Waits for in-flight bets (they hold FOR SHARE on the round row). */
export class StartRoundService extends ServiceBase {
  static schema = { type: 'object', required: ['roundId'], properties: { roundId: { type: 'integer', minimum: 1 } }, additionalProperties: false }
  static transactional = true

  async run () {
    const { rows } = await this.ctx.db.query(
      `UPDATE crash_rounds SET status = 'running', started_at = $2
       WHERE id = $1 AND status = 'betting' RETURNING *`,
      [this.args.roundId, this.ctx.now().toISOString()]
    )
    const round = rows[0]
    if (!round) return { round: null, autoTargets: [] }

    // Distinct auto-cash-out targets that will be reached before the crash; the worker schedules
    // one delayed job per target so those bets settle live, at the right moment.
    const { rows: targets } = await this.ctx.db.query(
      `SELECT DISTINCT auto_cashout FROM crash_bets
       WHERE round_id = $1 AND status = 'active' AND auto_cashout IS NOT NULL AND auto_cashout < $2
       ORDER BY auto_cashout`,
      [round.id, round.crash_point]
    )
    this.ctx.afterCommit(() => this.ctx.emitter.broadcast(CRASH_NAMESPACE, 'round:running', { round: toPublicRound(round), serverTime: Date.now() }))
    return { round, autoTargets: targets.map((t) => t.auto_cashout) }
  }
}
