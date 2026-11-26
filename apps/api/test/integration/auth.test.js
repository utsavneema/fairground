import { beforeEach, describe, expect, it } from 'vitest'
import { api, auth, createPlayer, resetDatabase } from '../helpers.js'

beforeEach(resetDatabase)

describe('auth', () => {
  it('registers with demo credits and never returns the password hash', async () => {
    const res = await api().post('/api/v1/auth/register').send({ username: 'Carol_1', password: 'password123' })
    expect(res.status).toBe(201)
    expect(res.body.user).toEqual({ id: expect.any(String), username: 'carol_1', role: 'player' })
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i)

    const me = await api().get('/api/v1/auth/me').set({ authorization: `Bearer ${res.body.token}` })
    expect(me.status).toBe(200)
    expect(me.body.balance).toBe(100000)
  })

  it('rejects unknown fields, so nobody can self-assign the admin role', async () => {
    const res = await api().post('/api/v1/auth/register').send({ username: 'mallory', password: 'password123', role: 'admin' })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(res.body.error.details).toContainEqual({ location: 'body', path: '/', message: 'unknown field "role"' })
  })

  it('reports every validation problem at once', async () => {
    const res = await api().post('/api/v1/auth/register').send({ username: 'x', password: 'short' })
    expect(res.status).toBe(400)
    expect(res.body.error.details.map((d) => d.path).sort()).toEqual(['/password', '/username'])
  })

  it('rejects duplicate usernames case-insensitively', async () => {
    await createPlayer('dave')
    const res = await api().post('/api/v1/auth/register').send({ username: 'DAVE', password: 'password123' })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('USERNAME_TAKEN')
  })

  it('logs in and refuses bad credentials with one generic message', async () => {
    await createPlayer('erin')
    const ok = await api().post('/api/v1/auth/login').send({ username: 'erin', password: 'password123' })
    expect(ok.status).toBe(200)
    const bad = await api().post('/api/v1/auth/login').send({ username: 'erin', password: 'wrong-password' })
    const ghost = await api().post('/api/v1/auth/login').send({ username: 'nobody', password: 'wrong-password' })
    expect(bad.status).toBe(401)
    expect(ghost.body.error.message).toBe(bad.body.error.message)
  })

  it('requires a valid token on protected routes', async () => {
    expect((await api().get('/api/v1/wallet')).status).toBe(401)
    expect((await api().get('/api/v1/wallet').set({ authorization: 'Bearer nope' })).status).toBe(401)
    const user = await createPlayer('frank')
    expect((await api().get('/api/v1/wallet').set(auth(user))).body).toEqual({ balance: 100000 })
  })
})
