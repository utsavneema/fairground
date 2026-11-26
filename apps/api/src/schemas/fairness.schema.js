import { hex64, multiplier, object } from '#src/schemas/common.schema.js'

export const fairnessSchemas = {
  chain: {
    response: object({ chainId: { type: 'integer' }, terminatingHash: hex64, salt: { type: 'string' }, length: { type: 'integer' }, roundsPlayed: { type: 'integer' } })
  },
  round: {
    request: { params: object({ id: { type: 'integer', minimum: 1 } }) },
    response: object({
      roundId: { type: 'integer' },
      seed: hex64,
      previousHash: hex64,
      salt: { type: 'string' },
      houseEdge: { type: 'number' },
      crashPoint: multiplier,
      chainId: { type: 'integer' },
      chainPosition: { type: 'integer' }
    })
  }
}
