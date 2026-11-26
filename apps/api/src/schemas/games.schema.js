import { game, money, object } from '#src/schemas/common.schema.js'

export const publicSetting = object({ game, enabled: { type: 'boolean' }, minBet: money, maxBet: money, houseEdge: { type: 'number' } })

export const gamesSchemas = {
  list: { response: object({ games: { type: 'array', items: publicSetting } }) }
}
