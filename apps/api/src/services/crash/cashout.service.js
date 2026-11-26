import { multiplierAt } from '@fairground/fairness'
import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors } from '#src/errors/app.error.js'
import { lockLatestRound, settleCashout } from '#src/helpers/crash.helpers.js'

/**
 * Manual cash-out. The multiplier comes from *server* time since the round started, never from the
 * client. FOR SHARE on the round serialises with end-round's UPDATE, so a cash-out either commits
 * before the crash is recorded or sees the round as crashed.
 */
export class CashoutService extends ServiceBase {
  static schema = { type: 'object', required: ['userId'], properties: { userId: { type: 'string', format: 'uuid' } }, additionalProperties: false }
  static transactional = true

  async run () {
    const round = await lockLatestRound(this.ctx, 'FOR SHARE')
    if (!round || round.status !== 'running') throw errors.conflict('ROUND_NOT_RUNNING', 'There is no round in progress')

    const { rows } = await this.ctx.db.query(
      `SELECT b.*, u.username FROM crash_bets b JOIN users u ON u.id = b.user_id
       WHERE b.round_id = $1 AND b.user_id = $2 FOR UPDATE OF b`,
      [round.id, this.args.userId]
    )
    const bet = rows[0]
    if (!bet) throw errors.notFound('NO_BET', 'You have no bet in this round')
    if (bet.status !== 'active') throw errors.conflict('BET_SETTLED', 'This bet is already settled')

    const current = multiplierAt(this.ctx.now().getTime() - Date.parse(round.started_at))
    // Deliberately vague: the crash point must not be revealed before the round's crash event.
    if (current >= round.crash_point) throw errors.conflict('TOO_LATE', 'Too late — the round has crashed')

    // If the auto target was already passed (its job just hasn't run yet), honour the target.
    const multiplier = bet.auto_cashout && bet.auto_cashout <= current ? bet.auto_cashout : current
    return settleCashout(this.ctx, bet, multiplier)
  }
}
