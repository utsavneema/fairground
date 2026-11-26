import { ServiceBase } from '#src/libs/serviceBase.js'
import { CRASH_NAMESPACE, loadRound, settleAutoCashouts } from '#src/helpers/crash.helpers.js'
import { toPublicRound } from '#src/helpers/dto.helpers.js'

/** running → crashed. Settles any auto-cash-out a late job missed, then marks the rest lost. */
export class EndRoundService extends ServiceBase {
  static schema = { type: 'object', required: ['roundId'], properties: { roundId: { type: 'integer', minimum: 1 } }, additionalProperties: false }
  static transactional = true

  async run () {
    const { roundId } = this.args
    const now = this.ctx.now().toISOString()
    const { rows } = await this.ctx.db.query(
      `UPDATE crash_rounds SET status = 'crashed', crashed_at = $2
       WHERE id = $1 AND status = 'running' RETURNING *`,
      [roundId, now]
    )
    if (!rows.length) return { round: null, lost: 0 }
    const round = rows[0]

    // Correctness never depends on job timing: anything with a target below the crash point wins.
    await settleAutoCashouts(this.ctx, round, round.crash_point)
    const { rowCount: lost } = await this.ctx.db.query(
      `UPDATE crash_bets SET status = 'lost', payout = 0, settled_at = $2
       WHERE round_id = $1 AND status = 'active'`,
      [roundId, now]
    )

    const revealed = await loadRound(this.ctx, 'r.id = $1', [roundId])
    this.ctx.afterCommit(() => this.ctx.emitter.broadcast(CRASH_NAMESPACE, 'round:crashed', { round: toPublicRound(revealed), serverTime: Date.now() }))
    return { round: revealed, lost }
  }
}
