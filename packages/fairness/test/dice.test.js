import { describe, expect, it } from 'vitest'
import { diceIsWin, diceMultiplier, diceRoll, diceWinChance, payoutFor, randomHex, sha256Hex, verifyDiceRoll } from '../src/index.js'

describe('dice roll', () => {
  it('is deterministic per (serverSeed, clientSeed, nonce) and within 0.00–99.99', () => {
    const server = randomHex(32)
    expect(diceRoll(server, 'client', 7)).toBe(diceRoll(server, 'client', 7))
    expect(diceRoll(server, 'client', 7)).not.toBe(diceRoll(server, 'client', 8))
    for (let n = 0; n < 2000; n++) {
      const roll = diceRoll(server, 'client', n)
      expect(roll).toBeGreaterThanOrEqual(0)
      expect(roll).toBeLessThanOrEqual(99.99)
    }
  })

  it('is roughly uniform (100k rolls into 10 buckets)', () => {
    const server = randomHex(32)
    const buckets = new Array(10).fill(0)
    for (let n = 0; n < 100000; n++) buckets[Math.floor(diceRoll(server, 'c', n) / 10)]++
    for (const count of buckets) expect(Math.abs(count - 10000)).toBeLessThan(600)
  })

  it('verifies against the committed hash', () => {
    const serverSeed = randomHex(32)
    const roll = diceRoll(serverSeed, 'abc', 3)
    expect(verifyDiceRoll({ serverSeed, serverSeedHash: sha256Hex(serverSeed), clientSeed: 'abc', nonce: 3, roll }).valid).toBe(true)
    expect(verifyDiceRoll({ serverSeed, serverSeedHash: sha256Hex('other'), clientSeed: 'abc', nonce: 3, roll }).valid).toBe(false)
  })
})

describe('dice odds', () => {
  it('computes exact win chances from outcome counts', () => {
    expect(diceWinChance(50, 'under')).toBe(0.5)
    expect(diceWinChance(50, 'over')).toBe(0.4999)
    expect(diceWinChance(2, 'under')).toBe(0.02)
  })

  it('wins under / over strictly', () => {
    expect(diceIsWin(49.99, 50, 'under')).toBe(true)
    expect(diceIsWin(50, 50, 'under')).toBe(false)
    expect(diceIsWin(50, 50, 'over')).toBe(false)
    expect(diceIsWin(50.01, 50, 'over')).toBe(true)
  })

  it('has an exact expected return of ~(1 - houseEdge) for every target', () => {
    for (const direction of ['under', 'over']) {
      for (let target = 2; target <= 98; target++) {
        const ev = diceWinChance(target, direction) * diceMultiplier(target, direction, 0.01)
        expect(ev).toBeLessThanOrEqual(0.99 + 1e-12) // float noise only
        expect(ev).toBeGreaterThan(0.989)
      }
    }
  })
})

describe('payoutFor', () => {
  it('floors to whole minor units without float drift', () => {
    expect(payoutFor(1000, 1.17)).toBe(1170)
    expect(payoutFor(333, 1.98)).toBe(659)
    expect(payoutFor(100000000, 999999.99)).toBe(99999999000000)
  })
})
