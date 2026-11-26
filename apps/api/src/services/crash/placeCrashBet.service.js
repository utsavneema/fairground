import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors, PG_UNIQUE_VIOLATION } from '#src/errors/app.error.js'
import { assertBetAllowed, getGameSettings } from '#src/helpers/settings.helpers.js'
import { debit } from '#src/helpers/wallet.helpers.js'
import { CRASH_NAMESPACE, lockLatestRound } from '#src/helpers/crash.helpers.js'
import { toPublicBet } from '#src/helpers/dto.helpers.js'

export class PlaceCrashBetService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['userId', 'username', 'amount'],
    properties: {
      userId: { type: 'string', format: 'uuid' },
      username: { type: 'string' },
      amount: { type: 'integer', minimum: 1 },
      autoCashout: { type: 'number', minimum: 1.01, maximum: 1000000 }
    },
    additionalProperties: false
  }

  static transactional = true

  async run () {
    const { userId, username, amount, autoCashout } = this.args
    const setting = await getGameSettings(this.ctx, 'crash')
    assertBetAllowed(setting, amount)

    // FOR SHARE lets many bets land concurrently but makes start-round wait until they commit.
    const round = await lockLatestRound(this.ctx, 'FOR SHARE')
    if (!round || round.status !== 'betting' || this.ctx.now().getTime() >= Date.parse(round.betting_ends_at)) {
      throw errors.conflict('BETTING_CLOSED', 'Betting is closed — wait for the next round')
    }

    let bet
    try {
      const { rows } = await this.ctx.db.query(
        'INSERT INTO crash_bets (round_id, user_id, amount, auto_cashout) VALUES ($1, $2, $3, $4) RETURNING *',
        [round.id, userId, amount, autoCashout ?? null]
      )
      bet = { ...rows[0], username }
    } catch (error) {
      if (error.code === PG_UNIQUE_VIOLATION) throw errors.conflict('ALREADY_BET', 'You already have a bet in this round')
      throw error
    }

    const balance = await debit(this.ctx, { userId, amount, refType: 'crash_bet', refId: bet.id })
    this.ctx.afterCommit(() => this.ctx.emitter.broadcast(CRASH_NAMESPACE, 'bet:placed', { bet: toPublicBet(bet), serverTime: Date.now() }))
    return { bet, balance }
  }
}
