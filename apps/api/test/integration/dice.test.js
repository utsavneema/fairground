import { beforeEach, describe, expect, it } from 'vitest'
import { verifyDiceRoll } from '@fairground/fairness'
import { withTransaction } from '#src/libs/db.js'
import { debit } from '#src/helpers/wallet.helpers.js'
import { api, auth, createPlayer, ledgerMismatches, resetDatabase, setBalance, testContext } from '../helpers.js'

beforeEach(resetDatabase)

const roll = (user, body) => api().post('/api/v1/dice/bets').set(auth(user)).send(body)

describe('dice', () => {
  it('settles a bet and keeps the ledger equal to the balance', async () => {
    const user = await createPlayer('gina')
    for (let i = 0; i < 15; i++) {
      const res = await roll(user, { amount: 1000, target: 50, direction: i % 2 ? 'over' : 'under' })
      expect(res.status).toBe(201)
      const { bet, balance } = res.body
      expect(bet.nonce).toBe(i)
      expect(bet.won).toBe(bet.direction === 'under' ? bet.roll < 50 : bet.roll > 50)
      expect(bet.payout).toBe(bet.won ? Math.floor(1000 * bet.multiplier) : 0)
      expect(balance).toBeGreaterThanOrEqual(0)
    }
    expect(await ledgerMismatches()).toEqual([])
  })

  it('reveals the server seed on rotation and every past roll verifies', async () => {
    const user = await createPlayer('hank')
    const before = await api().get('/api/v1/dice/seed').set(auth(user))
    for (let i = 0; i < 5; i++) await roll(user, { amount: 100, target: 30, direction: 'under' })

    const hidden = await api().get('/api/v1/dice/bets').set(auth(user))
    expect(hidden.body.bets.every((b) => b.serverSeed === null)).toBe(true)

    const rotated = await api().post('/api/v1/dice/seed/rotate').set(auth(user)).send({ clientSeed: 'my-lucky-seed' })
    expect(rotated.status).toBe(200)
    expect(rotated.body.revealed.serverSeedHash).toBe(before.body.serverSeedHash)
    expect(rotated.body.current).toMatchObject({ clientSeed: 'my-lucky-seed', nonce: 0 })

    const { body } = await api().get('/api/v1/dice/bets').set(auth(user))
    expect(body.bets).toHaveLength(5)
    for (const bet of body.bets) {
      expect(verifyDiceRoll({ ...bet, serverSeed: bet.serverSeed }).valid).toBe(true)
    }
  })

  it('validates the bet before touching the wallet', async () => {
    const user = await createPlayer('ivy')
    const res = await roll(user, { amount: 100, target: 99, direction: 'sideways' })
    expect(res.status).toBe(400)
    expect(res.body.error.details.map((d) => d.path).sort()).toEqual(['/direction', '/target'])
    expect((await roll(user, { amount: 50, target: 50, direction: 'under' })).body.error.code).toBe('BET_OUT_OF_RANGE')
    expect((await api().get('/api/v1/wallet').set(auth(user))).body.balance).toBe(100000)
  })

  it('refuses a bet larger than the balance', async () => {
    const user = await createPlayer('jack', { balance: 500 })
    const res = await roll(user, { amount: 1000, target: 50, direction: 'under' })
    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('INSUFFICIENT_FUNDS')
  })
})

describe('wallet concurrency', () => {
  it('20 simultaneous 10.00 debits against 50.00 succeed exactly 5 times', async () => {
    const user = await createPlayer('kate', { balance: 5000 })
    const attempts = Array.from({ length: 20 }, (_, i) => withTransaction(testContext(), (ctx) =>
      debit(ctx, { userId: user.id, amount: 1000, refType: 'test_bet', refId: `concurrency-${i}` })))
    const results = await Promise.allSettled(attempts)

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5)
    expect(results.filter((r) => r.status === 'rejected').every((r) => r.reason.code === 'INSUFFICIENT_FUNDS')).toBe(true)
    expect((await api().get('/api/v1/wallet').set(auth(user))).body.balance).toBe(0)
    expect(await ledgerMismatches()).toEqual([])
  })

  it('parallel dice rolls never reuse a nonce or overdraw', async () => {
    const user = await createPlayer('liam', { balance: 3000 })
    const results = await Promise.all(Array.from({ length: 12 }, () => roll(user, { amount: 1000, target: 98, direction: 'over' })))
    const accepted = results.filter((r) => r.status === 201).map((r) => r.body.bet.nonce)
    expect(new Set(accepted).size).toBe(accepted.length)
    expect(results.every((r) => r.status === 201 || r.body.error.code === 'INSUFFICIENT_FUNDS')).toBe(true)
    expect(await ledgerMismatches()).toEqual([])
  })
})
