import { describe, expect, it } from 'vitest'
import { ServiceBase } from '#src/libs/serviceBase.js'
import { send } from '#src/helpers/response.helpers.js'
import { loadConfig } from '#src/config/env.js'

class EchoService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['n'],
    properties: { n: { type: 'integer' }, tag: { type: 'string', default: 'none' } },
    additionalProperties: false
  }

  async run () { return this.args }
}

const fakeRes = () => ({ statusCode: 0, body: undefined, status (code) { this.statusCode = code; return this }, json (body) { this.body = body; return this } })

describe('ServiceBase', () => {
  it('validates input, applies defaults and does not mutate the caller', async () => {
    const input = { n: 1 }
    expect(await EchoService.run(input, {})).toEqual({ n: 1, tag: 'none' })
    expect(input).toEqual({ n: 1 })
    await expect(EchoService.run({ n: 'one' }, {})).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 })
  })
})

describe('send() response whitelist', () => {
  const schema = { type: 'object', required: ['id'], properties: { id: { type: 'integer' } }, additionalProperties: false }

  it('strips undeclared fields', () => {
    const res = fakeRes()
    send(res, 200, { id: 7, password_hash: 'secret', seed: 'abc' }, schema)
    expect(res.body).toEqual({ id: 7 })
  })

  it('fails closed when the payload breaks the contract', () => {
    expect(() => send(fakeRes(), 200, { id: 'seven' }, schema)).toThrow(/Response did not match/)
  })
})

describe('env config', () => {
  it('lists every problem at boot', () => {
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x', JWT_SECRET: 'short' })).toThrow(/DATABASE_URL|REDIS_URL|JWT_SECRET/)
  })

  it('coerces and defaults', () => {
    const cfg = loadConfig({ DATABASE_URL: 'postgres://a', REDIS_URL: 'redis://b', JWT_SECRET: 'x'.repeat(16), PORT: '8080' })
    expect(cfg.PORT).toBe(8080)
    expect(cfg.NODE_ENV).toBe('development')
  })
})
