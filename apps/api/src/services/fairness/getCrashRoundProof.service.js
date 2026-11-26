import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors } from '#src/errors/app.error.js'

/** Everything needed to recompute a crashed round: its seed, the previous link and the salt. */
export class GetCrashRoundProofService extends ServiceBase {
  static schema = { type: 'object', required: ['roundId'], properties: { roundId: { type: 'integer', minimum: 1 } }, additionalProperties: false }

  async run () {
    const { rows } = await this.ctx.db.query(
      `SELECT r.id, r.house_edge, r.crash_point, r.chain_id, r.chain_position, c.salt,
              s.seed, p.seed AS previous_hash
       FROM crash_rounds r
       JOIN crash_chains c ON c.id = r.chain_id
       JOIN crash_seeds s ON s.chain_id = r.chain_id AND s.position = r.chain_position
       JOIN crash_seeds p ON p.chain_id = r.chain_id AND p.position = r.chain_position - 1
       WHERE r.id = $1 AND r.status = 'crashed'`,
      [this.args.roundId]
    )
    const row = rows[0]
    if (!row) throw errors.notFound('ROUND_NOT_FOUND', 'Round not found or not finished yet')
    return {
      roundId: row.id,
      seed: row.seed,
      previousHash: row.previous_hash,
      salt: row.salt,
      houseEdge: row.house_edge,
      crashPoint: row.crash_point,
      chainId: row.chain_id,
      chainPosition: row.chain_position
    }
  }
}
