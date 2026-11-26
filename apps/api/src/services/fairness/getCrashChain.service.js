import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors } from '#src/errors/app.error.js'

export class GetCrashChainService extends ServiceBase {
  async run () {
    const { rows } = await this.ctx.db.query(
      `SELECT c.*, (SELECT COUNT(*)::int FROM crash_rounds r WHERE r.chain_id = c.id AND r.status = 'crashed') AS rounds_played
       FROM crash_chains c WHERE c.active LIMIT 1`
    )
    const chain = rows[0]
    if (!chain) throw errors.notFound('CHAIN_NOT_FOUND', 'No hash chain yet — the first round has not opened')
    return { chainId: chain.id, terminatingHash: chain.terminating_hash, salt: chain.salt, length: chain.length, roundsPlayed: chain.rounds_played }
  }
}
