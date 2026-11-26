// Reusable fragments. Request and response schemas are built from these so the contract in
// docs/01-design.md has one definition per concept.
export const uuid = { type: 'string', format: 'uuid' }
export const money = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER }
export const stake = { type: 'integer', minimum: 1, maximum: 100000000 }
export const isoDate = { type: 'string', format: 'date-time' }
export const nullableIsoDate = { type: ['string', 'null'], format: 'date-time' }
export const multiplier = { type: 'number', minimum: 1 }
export const nullableMultiplier = { type: ['number', 'null'], minimum: 1 }
export const game = { type: 'string', enum: ['crash', 'dice'] }
export const hex64 = { type: 'string', pattern: '^[0-9a-f]{64}$' }
export const clientSeed = { type: 'string', pattern: '^[A-Za-z0-9_-]{1,64}$' }

export const object = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
})

export const emptyBody = object({})

export const paginationQuery = (extra = {}) => object({
  limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
  ...extra
}, [])

export const user = object({ id: uuid, username: { type: 'string' }, role: { type: 'string', enum: ['player', 'admin'] } })
