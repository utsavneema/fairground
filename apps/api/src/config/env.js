import { ajvCoerce, toErrorDetails } from '#src/libs/ajv.js'

const schema = {
  type: 'object',
  properties: {
    NODE_ENV: { type: 'string', enum: ['development', 'test', 'production'], default: 'development' },
    PORT: { type: 'integer', minimum: 1, maximum: 65535, default: 4000 },
    DATABASE_URL: { type: 'string', pattern: '^postgres(ql)?://' },
    REDIS_URL: { type: 'string', pattern: '^rediss?://' },
    JWT_SECRET: { type: 'string', minLength: 16 },
    JWT_EXPIRES_IN: { type: 'string', default: '12h' },
    CORS_ORIGIN: { type: 'string', default: 'http://localhost:5173' },
    LOG_LEVEL: { type: 'string', enum: ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'], default: 'info' },
    ADMIN_PASSWORD: { type: 'string', minLength: 8, default: 'admin12345' },
    CRASH_CHAIN_LENGTH: { type: 'integer', minimum: 10, maximum: 1000000, default: 20000 }
  },
  required: ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET'],
  additionalProperties: false
}

const validate = ajvCoerce.compile(schema)

// Fail fast at boot and list every problem at once instead of crashing on first use.
export const loadConfig = (env) => {
  const picked = Object.fromEntries(Object.keys(schema.properties).filter((key) => env[key] !== undefined).map((key) => [key, env[key]]))
  if (!validate(picked)) {
    const lines = toErrorDetails(validate.errors, 'env').map((d) => `  ${d.path} ${d.message}`).join('\n')
    throw new Error(`Invalid environment configuration:\n${lines}`)
  }
  return Object.freeze(picked)
}

export const config = loadConfig(process.env)
