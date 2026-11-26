import { ajv, ajvCoerce, toErrorDetails } from '#src/libs/ajv.js'
import { ValidationError } from '#src/errors/app.error.js'

const LOCATIONS = {
  body: ajv, // JSON already has types: no coercion, unknown fields rejected by the schema
  query: ajvCoerce,
  params: ajvCoerce
}

/**
 * validate({ body, query, params }) compiles each schema once at route definition time.
 * Validated, defaulted copies are exposed on `req.valid`; `req` itself is never mutated.
 */
export const validate = (schemas) => {
  const compiled = Object.entries(schemas).map(([location, schema]) => {
    if (!LOCATIONS[location]) throw new Error(`validate(): unknown location "${location}"`)
    return [location, LOCATIONS[location].compile(schema)]
  })

  return function validateMiddleware (req, res, next) {
    const valid = {}
    const details = []
    for (const [location, check] of compiled) {
      const data = structuredClone({ ...(req[location] ?? {}) })
      if (!check(data)) details.push(...toErrorDetails(check.errors, location))
      valid[location] = data
    }
    if (details.length) return next(new ValidationError(details))
    req.valid = valid
    next()
  }
}
