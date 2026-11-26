import { clientSeed, emptyBody, hex64, isoDate, money, object, paginationQuery, stake } from '#src/schemas/common.schema.js'

const direction = { type: 'string', enum: ['over', 'under'] }

export const diceBet = object({
  id: { type: 'integer' },
  amount: money,
  target: { type: 'integer' },
  direction,
  roll: { type: 'number' },
  winChance: { type: 'number' },
  multiplier: { type: 'number' },
  payout: money,
  won: { type: 'boolean' },
  nonce: { type: 'integer' },
  clientSeed: { type: 'string' },
  serverSeedHash: hex64,
  serverSeed: { type: ['string', 'null'] },
  createdAt: isoDate
}, ['id', 'amount', 'target', 'direction', 'roll', 'winChance', 'multiplier', 'payout', 'won', 'nonce', 'clientSeed', 'serverSeedHash', 'createdAt'])

const currentSeed = object({ serverSeedHash: hex64, clientSeed: { type: 'string' }, nonce: { type: 'integer' } })

export const diceSchemas = {
  placeBet: {
    request: { body: object({ amount: stake, target: { type: 'integer', minimum: 2, maximum: 98 }, direction }) },
    response: object({ bet: diceBet, balance: money })
  },
  listBets: {
    request: { query: paginationQuery() },
    response: object({ bets: { type: 'array', items: diceBet } })
  },
  seed: { response: currentSeed },
  rotateSeed: {
    request: { body: object({ clientSeed }, []) },
    response: object({
      revealed: object({ serverSeed: hex64, serverSeedHash: hex64, clientSeed: { type: 'string' }, lastNonce: { type: 'integer' } }),
      current: currentSeed
    })
  },
  emptyBody
}
