import { ServiceBase } from '#src/libs/serviceBase.js'
import { toDiceBet } from '#src/helpers/dto.helpers.js'

export class ListDiceBetsService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['userId'],
    properties: { userId: { type: 'string', format: 'uuid' }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
    additionalProperties: false
  }

  async run () {
    // The server seed is only returned once that seed has been rotated out (revealed).
    const { rows } = await this.ctx.db.query(
      `SELECT b.*, s.client_seed, s.server_seed_hash,
              CASE WHEN s.revealed_at IS NOT NULL THEN s.server_seed END AS revealed_server_seed
       FROM dice_bets b JOIN dice_seeds s ON s.id = b.seed_id
       WHERE b.user_id = $1 ORDER BY b.id DESC LIMIT $2`,
      [this.args.userId, this.args.limit]
    )
    return { bets: rows.map(toDiceBet) }
  }
}
