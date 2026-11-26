import request from 'supertest'
import { pool, withTransaction } from '#src/libs/db.js'
import { redis } from '#src/libs/redis.js'
import { createContext } from '#src/libs/context.js'
import { createApp } from '#src/app.js'
import { seedGameSettings } from '#src/db/seeds.js'
import { RegisterService } from '#src/services/auth/register.service.js'
import { signToken } from '#src/helpers/token.helpers.js'

export const app = createApp()
export const api = () => request(app)

export const resetDatabase = async () => {
  await pool.query(`TRUNCATE users, wallets, ledger_entries, game_settings, crash_chains, crash_seeds,
                    crash_rounds, crash_bets, dice_seeds, dice_bets RESTART IDENTITY CASCADE`)
  await redis.flushdb()
  await seedGameSettings(pool)
}

export const recordingEmitter = () => {
  const events = []
  return {
    events,
    broadcast: (namespace, event, payload) => events.push({ namespace, event, payload }),
    toRoom: (namespace, room, event, payload) => events.push({ namespace, room, event, payload })
  }
}

/** A controllable clock so round timing is exact and tests never sleep. */
export const fakeClock = (start = Date.parse('2026-01-01T00:00:00.000Z')) => {
  let now = start
  return { now: () => new Date(now), set: (ms) => { now = ms }, advance: (ms) => { now += ms } }
}

export const testContext = (overrides = {}) => createContext({ emitter: recordingEmitter(), ...overrides })

export const createPlayer = async (username, { balance } = {}) => {
  const { user } = await RegisterService.run({ username, password: 'password123' }, testContext())
  if (balance !== undefined) await setBalance(user.id, balance)
  return { ...user, token: signToken(user) }
}

export const createAdmin = async () => {
  const { user } = await RegisterService.run({ username: 'boss', password: 'password123', role: 'admin' }, testContext())
  return { ...user, token: signToken(user) }
}

// Test-only: adjusts the balance with a matching ledger row so the ledger invariant still holds.
export const setBalance = async (userId, balance) => withTransaction(createContext(), async (ctx) => {
  const { rows } = await ctx.db.query('SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE', [userId])
  const delta = balance - rows[0].balance
  if (delta === 0) return
  await ctx.db.query('UPDATE wallets SET balance = $2 WHERE user_id = $1', [userId, balance])
  await ctx.db.query(
    `INSERT INTO ledger_entries (user_id, kind, amount, balance_after, ref_type, ref_id)
     VALUES ($1, 'faucet', $2, $3, 'test', gen_random_uuid()::text)`,
    [userId, delta, balance]
  )
})

/** For every wallet: SUM(ledger) must equal the balance. */
export const ledgerMismatches = async () => {
  const { rows } = await pool.query(
    `SELECT w.user_id, w.balance, COALESCE(SUM(l.amount), 0)::bigint AS ledger_total
     FROM wallets w LEFT JOIN ledger_entries l ON l.user_id = w.user_id
     GROUP BY w.user_id, w.balance HAVING w.balance <> COALESCE(SUM(l.amount), 0)`
  )
  return rows
}

export const auth = (user) => ({ authorization: `Bearer ${user.token}` })
