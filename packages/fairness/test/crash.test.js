import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { crashPointFromSeed, generateChain, multiplierAt, timeToReach, verifyChainLink, verifyCrashRound } from '../src/index.js'
import { sha256Hex } from '../src/hash.js'

describe('hash chain', () => {
  it('links every seed to the previous one with sha256', () => {
    const seeds = generateChain(50, 'a'.repeat(64))
    expect(seeds).toHaveLength(51)
    for (let k = 1; k <= 50; k++) expect(verifyChainLink(seeds[k], seeds[k - 1])).toBe(true)
  })

  it('uses the same sha256 as standard tooling (echo -n seed | sha256sum)', () => {
    const seed = 'deadbeef'
    expect(sha256Hex(seed)).toBe(createHash('sha256').update(seed, 'utf8').digest('hex'))
  })

  it('rejects a tampered seed', () => {
    const seeds = generateChain(3)
    expect(verifyChainLink(seeds[2].replace(/.$/, (c) => (c === '0' ? '1' : '0')), seeds[1])).toBe(false)
  })
})

describe('crash point', () => {
  it('is deterministic and at least 1.00', () => {
    const a = crashPointFromSeed('seed-one', 'salt', 0.01)
    expect(crashPointFromSeed('seed-one', 'salt', 0.01)).toBe(a)
    expect(a).toBeGreaterThanOrEqual(1)
    expect(Math.round(a * 100)).toBe(a * 100) // two decimals
  })

  it('returns 1 - houseEdge to a player at any fixed cash-out target (200k rounds)', () => {
    const seeds = generateChain(200000)
    const points = seeds.slice(1).map((seed) => crashPointFromSeed(seed, 'salt', 0.01))
    for (const target of [1.5, 2, 10]) {
      const rtp = points.filter((p) => p > target).length * target / points.length
      // P(crash > target) * target -> 0.99. Tolerance covers sampling noise at 200k rounds.
      expect(rtp).toBeGreaterThan(0.99 - 0.03)
      expect(rtp).toBeLessThan(0.99 + 0.03)
    }
    const instant = points.filter((p) => p === 1).length / points.length
    expect(instant).toBeGreaterThan(0.005)
    expect(instant).toBeLessThan(0.03)
  })

  it('verifies a round end to end', () => {
    const seeds = generateChain(5)
    const crashPoint = crashPointFromSeed(seeds[3], 'pepper', 0.02)
    expect(verifyCrashRound({ seed: seeds[3], previousHash: seeds[2], salt: 'pepper', houseEdge: 0.02, crashPoint }).valid).toBe(true)
    expect(verifyCrashRound({ seed: seeds[3], previousHash: seeds[2], salt: 'pepper', houseEdge: 0.02, crashPoint: crashPoint + 0.01 }).valid).toBe(false)
  })
})

describe('curve', () => {
  it('starts at 1.00 and grows', () => {
    expect(multiplierAt(0)).toBe(1)
    expect(multiplierAt(-5)).toBe(1)
    expect(multiplierAt(10000)).toBeGreaterThan(multiplierAt(5000))
  })

  it('timeToReach is the first moment the displayed multiplier reaches the target', () => {
    for (const m of [1.01, 1.5, 2, 3.33, 10, 100]) {
      const t = timeToReach(m)
      expect(multiplierAt(t)).toBeGreaterThanOrEqual(m)
      expect(multiplierAt(t - 2)).toBeLessThan(m)
    }
  })
})
