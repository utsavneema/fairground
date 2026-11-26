import { game, money, object, stake } from '#src/schemas/common.schema.js'

export const crashConfig = object({
  bettingWindowMs: { type: 'integer', minimum: 3000, maximum: 60000 },
  cooldownMs: { type: 'integer', minimum: 1000, maximum: 30000 }
}, [])

export const diceConfig = object({}, [])

const setting = object({
  game,
  enabled: { type: 'boolean' },
  minBet: money,
  maxBet: money,
  houseEdge: { type: 'number' },
  config: { type: 'object' }
})

const gameStats = object({
  game,
  bets: { type: 'integer' },
  wagered: { type: 'integer' },
  paidOut: { type: 'integer' },
  rtp: { type: ['number', 'null'] },
  profit: { type: 'integer' }
})

export const adminSchemas = {
  listSettings: { response: object({ settings: { type: 'array', items: setting } }) },
  updateSetting: {
    request: {
      params: object({ game }),
      body: {
        ...object({
          enabled: { type: 'boolean' },
          minBet: stake,
          maxBet: stake,
          houseEdge: { type: 'number', minimum: 0, maximum: 0.2 },
          config: { type: 'object' } // shape depends on the game; checked in the service
        }, []),
        minProperties: 1
      }
    },
    response: object({ setting })
  },
  stats: {
    response: object({
      games: { type: 'array', items: gameStats },
      crash: object({ rounds: { type: 'integer' }, avgCrashPoint: { type: ['number', 'null'] } }),
      players: { type: 'integer' }
    })
  }
}
