import { randomUUID } from 'node:crypto'
import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors } from '#src/errors/app.error.js'
import { credit } from '#src/helpers/wallet.helpers.js'

export const FAUCET_AMOUNT = 100000 // 1,000.00
export const FAUCET_THRESHOLD = 10000 // only when below 100.00
const COOLDOWN_SECONDS = 60

export class ClaimFaucetService extends ServiceBase {
  static schema = { type: 'object', required: ['userId'], properties: { userId: { type: 'string', format: 'uuid' } }, additionalProperties: false }
  static transactional = true

  async run () {
    const { userId } = this.args
    const { rows } = await this.ctx.db.query('SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE', [userId])
    if (rows[0].balance >= FAUCET_THRESHOLD) {
      throw errors.conflict('FAUCET_NOT_NEEDED', 'The faucet is only available when your balance is below 100.00')
    }
    // SET NX is atomic, so two simultaneous claims cannot both pass the cooldown.
    const acquired = await this.ctx.redis.set(`faucet:${userId}`, '1', 'EX', COOLDOWN_SECONDS, 'NX')
    if (!acquired) throw errors.tooMany('FAUCET_COOLDOWN', 'You can use the faucet once a minute')

    const balance = await credit(this.ctx, { userId, amount: FAUCET_AMOUNT, kind: 'faucet', refType: 'faucet', refId: randomUUID() })
    return { balance, credited: FAUCET_AMOUNT }
  }
}
