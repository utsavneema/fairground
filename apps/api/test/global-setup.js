import pg from 'pg'
import { migrate } from '../src/db/migrator.js'

// Fresh schema per run so tests never depend on leftovers from a previous run.
export default async function setup () {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://fairground:fairground@localhost:5433/fairground_test' })
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
  await migrate(pool, {})
  await pool.end()
}
