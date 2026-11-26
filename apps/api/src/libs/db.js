import pg from 'pg'
import { config } from '#src/config/env.js'

// BIGINT money and NUMERIC multipliers come back as JS numbers; timestamps as ISO strings so they
// can be validated and serialized without Date special cases.
const parseTimestamp = pg.types.getTypeParser(pg.types.builtins.TIMESTAMPTZ)
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value))
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value) => Number(value))
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (value) => parseTimestamp(value).toISOString())

export const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 10 })

/**
 * Unit of work. Opens a transaction, or joins the caller's if one is already open, so services
 * can call other services without nesting BEGINs. Hooks registered with ctx.afterCommit run only
 * after COMMIT succeeds, so a rolled-back bet never emits a socket event or schedules a job.
 */
export const withTransaction = async (ctx, fn) => {
  if (ctx.inTransaction) return fn(ctx)

  const client = await pool.connect()
  const hooks = []
  const txCtx = { ...ctx, db: client, inTransaction: true, afterCommit: (hook) => hooks.push(hook) }

  let result
  try {
    await client.query('BEGIN')
    result = await fn(txCtx)
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }

  for (const hook of hooks) {
    try {
      await hook()
    } catch (error) {
      ctx.log?.error({ err: error }, 'afterCommit hook failed')
    }
  }
  return result
}
