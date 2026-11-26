import { ServiceBase } from '#src/libs/serviceBase.js'
import { ajv, toErrorDetails } from '#src/libs/ajv.js'
import { errors, ValidationError } from '#src/errors/app.error.js'
import { invalidateGameSettings } from '#src/helpers/settings.helpers.js'
import { toSetting } from '#src/helpers/dto.helpers.js'
import { crashConfig, diceConfig } from '#src/schemas/admin.schema.js'

// `config` is free-form at the HTTP layer because its shape depends on the game.
const configValidators = { crash: ajv.compile(crashConfig), dice: ajv.compile(diceConfig) }

export class UpdateSettingService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['game'],
    properties: {
      game: { type: 'string', enum: ['crash', 'dice'] },
      enabled: { type: 'boolean' },
      minBet: { type: 'integer', minimum: 1 },
      maxBet: { type: 'integer', minimum: 1 },
      houseEdge: { type: 'number', minimum: 0, maximum: 0.2 },
      config: { type: 'object' }
    },
    additionalProperties: false
  }

  static transactional = true

  async run () {
    const { game, ...patch } = this.args
    const { rows } = await this.ctx.db.query('SELECT * FROM game_settings WHERE game = $1 FOR UPDATE', [game])
    if (!rows.length) throw errors.notFound('GAME_NOT_FOUND', `Game "${game}" is not configured`)
    const current = toSetting(rows[0])

    if (patch.config) {
      const check = configValidators[game]
      const config = structuredClone(patch.config)
      if (!check(config)) throw new ValidationError(toErrorDetails(check.errors, 'body').map((d) => ({ ...d, path: `/config${d.path === '/' ? '' : d.path}` })))
    }

    const next = { ...current, ...patch, config: { ...current.config, ...(patch.config ?? {}) } }
    if (next.minBet > next.maxBet) throw errors.unprocessable('INVALID_BET_LIMITS', 'minBet cannot be greater than maxBet')

    const { rows: updated } = await this.ctx.db.query(
      `UPDATE game_settings SET enabled = $2, min_bet = $3, max_bet = $4, house_edge = $5, config = $6, updated_at = now()
       WHERE game = $1 RETURNING *`,
      [game, next.enabled, next.minBet, next.maxBet, next.houseEdge, next.config]
    )
    // Invalidate after commit so no reader can repopulate the cache with the old row in between.
    this.ctx.afterCommit(() => invalidateGameSettings(this.ctx, game))
    return { setting: toSetting(updated[0]) }
  }
}
