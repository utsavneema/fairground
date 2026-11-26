import { ajvResponse, toErrorDetails } from '#src/libs/ajv.js'
import { AppError } from '#src/errors/app.error.js'

const validators = new WeakMap()

const compile = (schema) => {
  if (!validators.has(schema)) validators.set(schema, ajvResponse.compile(schema))
  return validators.get(schema)
}

/**
 * Validates the payload against the route's response schema, stripping undeclared fields.
 * Fails closed: a response that does not match its contract is a 500, never a partial leak.
 */
export const send = (res, status, data, schema) => {
  const payload = structuredClone(data)
  const check = compile(schema)
  if (!check(payload)) {
    throw new AppError(500, 'RESPONSE_VALIDATION_ERROR', 'Response did not match its schema', toErrorDetails(check.errors, 'response'))
  }
  return res.status(status).json(payload)
}
