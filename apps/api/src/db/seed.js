import { config } from '#src/config/env.js'
import { pool } from '#src/libs/db.js'
import { redis } from '#src/libs/redis.js'
import { createContext } from '#src/libs/context.js'
import { seedDemoUsers, seedGameSettings } from '#src/db/seeds.js'

try {
  await seedGameSettings(pool)
  await seedDemoUsers(createContext({ afterCommit: () => {} }), config.ADMIN_PASSWORD)
  console.info('seed complete (admin, alice, bob)')
} finally {
  await pool.end()
  redis.disconnect()
}
