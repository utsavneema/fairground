import { beforeEach, describe, expect, it } from 'vitest'
import { api, auth, createAdmin, createPlayer, resetDatabase } from '../helpers.js'

beforeEach(resetDatabase)

describe('admin', () => {
  it('is forbidden to players', async () => {
    const player = await createPlayer('uma')
    expect((await api().get('/api/v1/admin/settings').set(auth(player))).status).toBe(403)
    expect((await api().get('/api/v1/admin/stats')).status).toBe(401)
  })

  it('updates settings and invalidates the cache immediately', async () => {
    const admin = await createAdmin()
    expect((await api().get('/api/v1/games')).body.games.find((g) => g.game === 'dice').houseEdge).toBe(0.01) // warms cache

    const res = await api().patch('/api/v1/admin/settings/dice').set(auth(admin)).send({ houseEdge: 0.02, maxBet: 50000 })
    expect(res.status).toBe(200)
    expect(res.body.setting).toMatchObject({ game: 'dice', houseEdge: 0.02, maxBet: 50000 })

    await new Promise((resolve) => setTimeout(resolve, 20)) // afterCommit invalidation is async
    expect((await api().get('/api/v1/games')).body.games.find((g) => g.game === 'dice').houseEdge).toBe(0.02)
  })

  it('validates per-game config and cross-field rules', async () => {
    const admin = await createAdmin()
    const tooFast = await api().patch('/api/v1/admin/settings/crash').set(auth(admin)).send({ config: { bettingWindowMs: 500 } })
    expect(tooFast.status).toBe(400)
    expect(tooFast.body.error.details[0].path).toBe('/config/bettingWindowMs')

    const inverted = await api().patch('/api/v1/admin/settings/crash').set(auth(admin)).send({ minBet: 5000, maxBet: 1000 })
    expect(inverted.status).toBe(422)

    const empty = await api().patch('/api/v1/admin/settings/crash').set(auth(admin)).send({})
    expect(empty.status).toBe(400)

    const unknownGame = await api().patch('/api/v1/admin/settings/poker').set(auth(admin)).send({ enabled: false })
    expect(unknownGame.status).toBe(400)
    expect(unknownGame.body.error.details[0].location).toBe('params')
  })

  it('reports stats', async () => {
    const admin = await createAdmin()
    const player = await createPlayer('vic')
    await api().post('/api/v1/dice/bets').set(auth(player)).send({ amount: 1000, target: 50, direction: 'under' })
    const res = await api().get('/api/v1/admin/stats').set(auth(admin))
    expect(res.status).toBe(200)
    expect(res.body.games.find((g) => g.game === 'dice')).toMatchObject({ bets: 1, wagered: 1000 })
    expect(res.body.players).toBe(1)
  })
})
