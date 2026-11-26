import { ServiceBase } from '#src/libs/serviceBase.js'
import { settleAutoCashouts } from '#src/helpers/crash.helpers.js'

export class AutoCashoutService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['roundId', 'target'],
    properties: { roundId: { type: 'integer', minimum: 1 }, target: { type: 'number', minimum: 1 } },
    additionalProperties: false
  }

  static transactional = true

  async run () {
    // FOR SHARE: blocks end-round from flipping the status while these payouts are written.
    const { rows } = await this.ctx.db.query('SELECT * FROM crash_rounds WHERE id = $1 FOR SHARE', [this.args.roundId])
    const round = rows[0]
    if (!round || round.status !== 'running') return { settled: [] }
    return { settled: await settleAutoCashouts(this.ctx, round, this.args.target) }
  }
}
