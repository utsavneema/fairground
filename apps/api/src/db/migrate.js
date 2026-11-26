import { pool } from '#src/libs/db.js'
import { migrate } from '#src/db/migrator.js'

try {
  await migrate(pool)
  console.info('migrations up to date')
} finally {
  await pool.end()
}
