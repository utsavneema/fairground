import Ajv from 'ajv'
import addFormats from 'ajv-formats'

// multipleOfPrecision avoids float false-negatives such as 2.33 % 0.01 !== 0.
const base = { allErrors: true, strict: true, allowUnionTypes: true, multipleOfPrecision: 8 }

// Request bodies and service inputs: types must already be right; defaults are filled in.
export const ajv = addFormats(new Ajv({ ...base, useDefaults: true }))

// Query strings, route params and env vars arrive as strings, so they are coerced.
export const ajvCoerce = addFormats(new Ajv({ ...base, useDefaults: true, coerceTypes: true }))

// Responses: the schema is a whitelist. Anything not declared is stripped before it leaves the
// process, so a password hash or an unrevealed seed cannot leak through a careless spread.
export const ajvResponse = addFormats(new Ajv({ ...base, removeAdditional: 'all' }))

export const toErrorDetails = (errors = [], location) => errors.map((error) => ({
  location,
  path: error.instancePath || (error.params?.missingProperty ? `/${error.params.missingProperty}` : '/'),
  message: error.params?.additionalProperty
    ? `unknown field "${error.params.additionalProperty}"`
    : error.message
}))
