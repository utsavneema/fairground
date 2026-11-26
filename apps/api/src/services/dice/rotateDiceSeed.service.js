import { ServiceBase } from '#src/libs/serviceBase.js'
import { createDiceSeed, lockActiveSeed } from '#src/helpers/dice.helpers.js'

export class RotateDiceSeedService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['userId'],
    properties: { userId: { type: 'string', format: 'uuid' }, clientSeed: { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' } },
    additionalProperties: false
  }

  static transactional = true

  async run () {
    const { userId, clientSeed } = this.args
    const old = await lockActiveSeed(this.ctx, userId)
    await this.ctx.db.query('UPDATE dice_seeds SET active = false, revealed_at = $2 WHERE id = $1', [old.id, this.ctx.now().toISOString()])
    const next = await createDiceSeed(this.ctx, userId, clientSeed ?? old.client_seed)
    return {
      revealed: { serverSeed: old.server_seed, serverSeedHash: old.server_seed_hash, clientSeed: old.client_seed, lastNonce: Math.max(0, old.nonce - 1) },
      current: { serverSeedHash: next.server_seed_hash, clientSeed: next.client_seed, nonce: next.nonce }
    }
  }
}
