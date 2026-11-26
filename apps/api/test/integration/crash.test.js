import { beforeEach, describe, expect, it } from 'vitest'
import { timeToReach, verifyCrashRound } from '@fairground/fairness'
import { pool } from '#src/libs/db.js'
import { OpenRoundService } from '#src/services/crash/openRound.service.js'
import { StartRoundService } from '#src/services/crash/startRound.service.js'
import { PlaceCrashBetService } from '#src/services/crash/placeCrashBet.service.js'
import { CashoutService } from '#src/services/crash/cashout.service.js'
import { AutoCashoutService } from '#src/services/crash/autoCashout.service.js'
import { EndRoundService } from '#src/services/crash/endRound.service.js'
import { api, createPlayer, fakeClock, ledgerMismatches, recordingEmitter, resetDatabase, testContext } from '../helpers.js'

beforeEach(resetDatabase)

const setup = async () => {
  const clock = fakeClock()
  const emitter = recordingEmitter()
  const ctx = () => testContext({ now: clock.now, emitter })
  const { round } = await OpenRoundService.run({}, ctx())
  return { clock, emitter, ctx, round }
}

const bet = (ctx, user, amount, autoCashout) =>
  PlaceCrashBetService.run({ userId: user.id, username: user.username, amount, ...(autoCashout ? { autoCashout } : {}) }, ctx())

const balanceOf = async (userId) => (await pool.query('SELECT balance FROM wallets WHERE user_id = $1', [userId])).rows[0].balance

describe('surge round lifecycle', () => {
  it('settles manual, auto, late and lost bets correctly', async () => {
    const { clock, emitter, ctx, round } = await setup()
    // Fix the crash point for a deterministic scenario (the real value comes from the chain).
    await pool.query('UPDATE crash_rounds SET crash_point = 3.00 WHERE id = $1', [round.id])

    const [manual, auto, greedy, idle] = await Promise.all(['mia', 'noah', 'olga', 'pete'].map((name) => createPlayer(name)))
    await bet(ctx, manual, 1000)
    await bet(ctx, auto, 1000, 1.5)
    await bet(ctx, greedy, 1000, 5)
    await bet(ctx, idle, 1000)

    clock.set(Date.parse(round.betting_ends_at))
    const started = await StartRoundService.run({ roundId: round.id }, ctx())
    expect(started.autoTargets).toEqual([1.5]) // 5.00 is never reached, so no job for it
    const t0 = clock.now().getTime()

    clock.set(t0 + timeToReach(1.5))
    await AutoCashoutService.run({ roundId: round.id, target: 1.5 }, ctx())

    clock.set(t0 + timeToReach(2))
    const cashed = await CashoutService.run({ userId: manual.id }, ctx())
    expect(cashed.bet).toMatchObject({ status: 'cashed_out', cashout_multiplier: 2, payout: 2000 })

    clock.set(t0 + timeToReach(3))
    await expect(CashoutService.run({ userId: idle.id }, ctx())).rejects.toMatchObject({ code: 'TOO_LATE' })

    const ended = await EndRoundService.run({ roundId: round.id }, ctx())
    expect(ended.lost).toBe(2)

    expect(await balanceOf(manual.id)).toBe(100000 + 1000)
    expect(await balanceOf(auto.id)).toBe(100000 + 500)
    expect(await balanceOf(greedy.id)).toBe(100000 - 1000)
    expect(await balanceOf(idle.id)).toBe(100000 - 1000)
    expect(await ledgerMismatches()).toEqual([])

    // Nothing broadcast before the crash may carry the seed or crash point.
    const names = emitter.events.filter((e) => e.namespace === '/crash').map((e) => e.event)
    expect(names).toEqual(['round:betting', 'bet:placed', 'bet:placed', 'bet:placed', 'bet:placed', 'round:running', 'bet:cashedOut', 'bet:cashedOut', 'round:crashed'])
    for (const e of emitter.events.filter((e) => e.event === 'round:betting' || e.event === 'round:running')) {
      expect(e.payload.round.seed).toBeNull()
      expect(e.payload.round.crashPoint).toBeNull()
    }
    const crashed = emitter.events.at(-1).payload.round
    expect(crashed.crashPoint).toBe(3)
    expect(crashed.seed).toMatch(/^[0-9a-f]{64}$/)
  })

  it('end-round settles an auto cash-out whose job never ran', async () => {
    const { clock, ctx, round } = await setup()
    await pool.query('UPDATE crash_rounds SET crash_point = 2.00 WHERE id = $1', [round.id])
    const player = await createPlayer('quinn')
    await bet(ctx, player, 1000, 1.8)
    clock.set(Date.parse(round.betting_ends_at))
    await StartRoundService.run({ roundId: round.id }, ctx())
    await EndRoundService.run({ roundId: round.id }, ctx())
    expect(await balanceOf(player.id)).toBe(100000 + 800)
  })

  it('rejects late bets, duplicate bets and cash-outs outside a running round', async () => {
    const { clock, ctx, round } = await setup()
    const player = await createPlayer('rosa')
    await bet(ctx, player, 1000)
    await expect(bet(ctx, player, 1000)).rejects.toMatchObject({ code: 'ALREADY_BET' })
    await expect(CashoutService.run({ userId: player.id }, ctx())).rejects.toMatchObject({ code: 'ROUND_NOT_RUNNING' })

    const late = await createPlayer('sam')
    clock.set(Date.parse(round.betting_ends_at))
    await expect(bet(ctx, late, 1000)).rejects.toMatchObject({ code: 'BETTING_CLOSED' })
  })

  it('transitions are idempotent, so a duplicate job is harmless', async () => {
    const { clock, ctx, round } = await setup()
    expect((await OpenRoundService.run({}, ctx())).created).toBe(false)
    clock.set(Date.parse(round.betting_ends_at))
    await StartRoundService.run({ roundId: round.id }, ctx())
    expect((await StartRoundService.run({ roundId: round.id }, ctx())).round).toBeNull()
    await EndRoundService.run({ roundId: round.id }, ctx())
    expect((await EndRoundService.run({ roundId: round.id }, ctx())).round).toBeNull()
  })
})

describe('surge over HTTP', () => {
  it('never exposes the seed or crash point of a live round', async () => {
    const { round } = await setup()
    const { rows } = await pool.query('SELECT seed FROM crash_seeds WHERE chain_id = $1 AND position = $2', [round.chain_id, round.chain_position])

    const res = await api().get('/api/v1/crash/state')
    expect(res.status).toBe(200)
    expect(res.body.round).toMatchObject({ id: round.id, status: 'betting', seed: null, crashPoint: null })
    expect(JSON.stringify(res.body)).not.toContain(rows[0].seed)
    expect(JSON.stringify(res.body)).not.toContain(String(round.crash_point))

    expect((await api().get(`/api/v1/fairness/crash/rounds/${round.id}`)).status).toBe(404)
  })

  it('publishes a proof that verifies with the shared fairness code', async () => {
    const { clock, ctx, round } = await setup()
    clock.set(Date.parse(round.betting_ends_at))
    await StartRoundService.run({ roundId: round.id }, ctx())
    await EndRoundService.run({ roundId: round.id }, ctx())

    const chain = await api().get('/api/v1/fairness/crash/chain')
    const proof = await api().get(`/api/v1/fairness/crash/rounds/${round.id}`)
    expect(proof.status).toBe(200)
    expect(proof.body.previousHash).toBe(chain.body.terminatingHash) // first round links to the published hash
    expect(verifyCrashRound(proof.body).valid).toBe(true)
  })

  it('validates bet bodies with Ajv, including 2-decimal auto cash-out', async () => {
    await OpenRoundService.run({}, testContext()) // real clock: HTTP requests use real time
    const player = await createPlayer('tina')
    const headers = { authorization: `Bearer ${player.token}` }
    const bad = await api().post('/api/v1/crash/bets').set(headers).send({ amount: 1000, autoCashout: 1.005 })
    expect(bad.status).toBe(400)
    expect(bad.body.error.details[0].path).toBe('/autoCashout')
    const ok = await api().post('/api/v1/crash/bets').set(headers).send({ amount: 1000, autoCashout: 2.33 })
    expect(ok.status).toBe(201)
    expect(ok.body.bet).toMatchObject({ autoCashout: 2.33, status: 'active', username: 'tina' })
    expect(ok.body.bet).not.toHaveProperty('user_id')
  })
})
