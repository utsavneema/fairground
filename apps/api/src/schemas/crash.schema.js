import { emptyBody, isoDate, money, multiplier, nullableIsoDate, nullableMultiplier, object, stake } from '#src/schemas/common.schema.js'

// crashPoint and seed are nullable on purpose: they are only filled once a round has crashed.
export const publicRound = object({
  id: { type: 'integer' },
  status: { type: 'string', enum: ['betting', 'running', 'crashed'] },
  bettingEndsAt: isoDate,
  startedAt: nullableIsoDate,
  crashedAt: nullableIsoDate,
  crashPoint: nullableMultiplier,
  seed: { type: ['string', 'null'], pattern: '^[0-9a-f]{64}$' },
  houseEdge: { type: 'number' },
  chainId: { type: 'integer' },
  chainPosition: { type: 'integer' }
})

export const publicBet = object({
  id: { type: 'integer' },
  roundId: { type: 'integer' },
  username: { type: 'string' },
  amount: money,
  autoCashout: nullableMultiplier,
  status: { type: 'string', enum: ['active', 'cashed_out', 'lost'] },
  cashoutMultiplier: nullableMultiplier,
  payout: { type: ['integer', 'null'] }
})

export const crashSchemas = {
  state: {
    response: object({
      serverTime: { type: 'integer' },
      round: { ...publicRound, type: ['object', 'null'] },
      bets: { type: 'array', items: publicBet },
      myBet: { ...publicBet, type: ['object', 'null'] },
      history: { type: 'array', items: object({ id: { type: 'integer' }, crashPoint: multiplier }) },
      settings: object({ enabled: { type: 'boolean' }, minBet: money, maxBet: money, houseEdge: { type: 'number' }, bettingWindowMs: { type: 'integer' } })
    })
  },
  placeBet: {
    request: {
      body: object({
        amount: stake,
        autoCashout: { type: 'number', minimum: 1.01, maximum: 1000000, multipleOf: 0.01 }
      }, ['amount'])
    },
    response: object({ bet: publicBet, balance: money })
  },
  cashout: {
    request: { body: emptyBody },
    response: object({ bet: publicBet, balance: money })
  }
}
