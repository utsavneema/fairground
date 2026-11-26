import { ServiceBase } from '#src/libs/serviceBase.js'

export class ListLedgerService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['userId'],
    properties: {
      userId: { type: 'string', format: 'uuid' },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      beforeId: { type: 'integer', minimum: 1 }
    },
    additionalProperties: false
  }

  // Keyset pagination: stable while new entries keep arriving, unlike OFFSET.
  async run () {
    const { userId, limit, beforeId } = this.args
    const { rows } = await this.ctx.db.query(
      `SELECT id, kind, amount, balance_after, ref_type, ref_id, created_at FROM ledger_entries
       WHERE user_id = $1 AND ($2::bigint IS NULL OR id < $2)
       ORDER BY id DESC LIMIT $3`,
      [userId, beforeId ?? null, limit]
    )
    return {
      entries: rows.map((r) => ({ id: r.id, kind: r.kind, amount: r.amount, balanceAfter: r.balance_after, refType: r.ref_type, refId: r.ref_id, createdAt: r.created_at })),
      nextBeforeId: rows.length === limit ? rows[rows.length - 1].id : null
    }
  }
}
