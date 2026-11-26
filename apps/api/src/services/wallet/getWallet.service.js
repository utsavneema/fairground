import { ServiceBase } from '#src/libs/serviceBase.js'
import { getBalance } from '#src/helpers/wallet.helpers.js'

export class GetWalletService extends ServiceBase {
  static schema = { type: 'object', required: ['userId'], properties: { userId: { type: 'string', format: 'uuid' } }, additionalProperties: false }

  async run () {
    return { balance: await getBalance(this.ctx, this.args.userId) }
  }
}
