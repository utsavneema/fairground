import { errors } from '#src/errors/app.error.js'
import { toSetting } from '#src/helpers/dto.helpers.js'

const CACHE_TTL_SECONDS = 30
export const settingsCacheKey = (game) => `settings:${game}`

/**
 * Cache-aside read. Writers call invalidateGameSettings() after commit, so the TTL is only a
 * safety net, not the invalidation strategy.
 */
export const getGameSettings = async (ctx, game) => {
  const cached = await ctx.redis.get(settingsCacheKey(game))
  if (cached) return JSON.parse(cached)

  const { rows } = await ctx.db.query('SELECT * FROM game_settings WHERE game = $1', [game])
  if (!rows.length) throw errors.notFound('GAME_NOT_FOUND', `Game "${game}" is not configured`)
  const setting = toSetting(rows[0])
  await ctx.redis.set(settingsCacheKey(game), JSON.stringify(setting), 'EX', CACHE_TTL_SECONDS)
  return setting
}

export const invalidateGameSettings = (ctx, game) => ctx.redis.del(settingsCacheKey(game))

export const assertBetAllowed = (setting, amount) => {
  if (!setting.enabled) throw errors.conflict('GAME_DISABLED', 'This game is currently disabled')
  if (amount < setting.minBet || amount > setting.maxBet) {
    throw errors.unprocessable('BET_OUT_OF_RANGE', `Bet must be between ${(setting.minBet / 100).toFixed(2)} and ${(setting.maxBet / 100).toFixed(2)}`)
  }
}
