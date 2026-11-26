import { ServiceBase } from '#src/libs/serviceBase.js'
import { lockActiveSeed } from '#src/helpers/dice.helpers.js'

export class GetDiceSeedService extends ServiceBase {
  static schema = { type: 'object', required: ['userId'], properties: { userId: { type: 'string', format: 'uuid' } }, additionalProperties: false }
  static transactional = true

  async run () {
    const seed = await lockActiveSeed(this.ctx, this.args.userId)
    return { serverSeedHash: seed.server_seed_hash, clientSeed: seed.client_seed, nonce: seed.nonce }
  }
}
