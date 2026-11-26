// Runs before any test file imports src/, so config/env.js sees the isolated test resources.
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://fairground:fairground@localhost:5433/fairground_test'
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:6380/1'
process.env.JWT_SECRET = 'test-secret-at-least-16-chars'
process.env.CRASH_CHAIN_LENGTH = '200'
