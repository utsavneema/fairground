import { toErrorDetails } from '#src/libs/ajv.js'

export class AppError extends Error {
  constructor (status, code, message, details) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.details = details
  }

  toJSON () {
    return { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) }
  }
}

export class ValidationError extends AppError {
  constructor (details, message = 'Request validation failed') {
    super(400, 'VALIDATION_ERROR', message, details)
    this.name = 'ValidationError'
  }

  static fromAjv (errors, location, message) {
    return new ValidationError(toErrorDetails(errors, location), message)
  }
}

export const errors = {
  unauthorized: (message = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'You do not have access to this resource') => new AppError(403, 'FORBIDDEN', message),
  notFound: (code, message) => new AppError(404, code, message),
  conflict: (code, message) => new AppError(409, code, message),
  unprocessable: (code, message) => new AppError(422, code, message),
  tooMany: (code, message) => new AppError(429, code, message)
}

export const PG_UNIQUE_VIOLATION = '23505'
