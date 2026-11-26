import { ServiceBase } from '#src/libs/serviceBase.js'
import { getGameSettings } from '#src/helpers/settings.helpers.js'
import { loadRound } from '#src/helpers/crash.helpers.js'
import { toPublicBet, toPublicRound } from '#src/helpers/dto.helpers.js'

export class GetCrashStateService extends ServiceBase {
  static schema = { type: 'object', properties: { userId: { type: 'string', format: 'uuid' } }, additionalProperties: false }

  async run () {
    const [round, setting, history] = await Promise.all([
      loadRound(this.ctx),
      getGameSettings(this.ctx, 'crash'),
      this.ctx.db.query(`SELECT id, crash_point FROM crash_rounds WHERE status = 'crashed' ORDER BY id DESC LIMIT 20`)
    ])

    let bets = []
    if (round) {
      const { rows } = await this.ctx.db.query(
        `SELECT b.*, u.username FROM crash_bets b JOIN users u ON u.id = b.user_id
         WHERE b.round_id = $1 ORDER BY b.amount DESC, b.id LIMIT 100`,
        [round.id]
      )
      bets = rows
    }
    const myBet = this.args.userId ? bets.find((b) => b.user_id === this.args.userId) ?? null : null

    return {
      serverTime: this.ctx.now().getTime(),
      round: toPublicRound(round),
      bets: bets.map(toPublicBet),
      myBet: myBet && toPublicBet(myBet),
      history: history.rows.map((r) => ({ id: r.id, crashPoint: r.crash_point })),
      settings: {
        enabled: setting.enabled,
        minBet: setting.minBet,
        maxBet: setting.maxBet,
        houseEdge: setting.houseEdge,
        bettingWindowMs: setting.config.bettingWindowMs
      }
    }
  }
}
