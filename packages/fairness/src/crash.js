import { hmacSha256Hex, randomHex, sha256Hex, TWO_POW_52 } from './hash.js'

// Curve: multiplier(t) = e^(GROWTH_PER_MS * t). 2x at ~6.9s, 10x at ~23s.
export const GROWTH_PER_MS = 0.0001

export const multiplierAt = (elapsedMs) => {
  if (elapsedMs <= 0) return 1
  return Math.floor(100 * Math.exp(GROWTH_PER_MS * elapsedMs)) / 100
}

// Smallest elapsed time at which the displayed multiplier reaches `multiplier`.
export const timeToReach = (multiplier) => {
  if (multiplier <= 1) return 0
  return Math.ceil(Math.log(multiplier) / GROWTH_PER_MS)
}

/**
 * Crash point for one round.
 * h = first 52 bits of HMAC_SHA256(seed, salt), e = 2^52
 * crash = max(1, floor(100 * (1 - edge) * e / (e - h)) / 100)
 * => P(crash >= x) = (1 - edge) / x for every 2-decimal x >= 1, so RTP = 1 - edge for any target.
 */
export const crashPointFromSeed = (seed, salt, houseEdge) => {
  const h = parseInt(hmacSha256Hex(seed, salt).slice(0, 13), 16)
  const point = Math.floor((100 * (1 - houseEdge) * TWO_POW_52) / (TWO_POW_52 - h)) / 100
  return Math.max(1, point)
}

/**
 * Hash chain: seeds[length] is random, seeds[k - 1] = sha256(seeds[k]).
 * seeds[0] is the public terminating hash; round k plays seeds[k].
 * Revealing seeds[k] after round k lets anyone check sha256(seeds[k]) === seeds[k - 1].
 */
export const generateChain = (length, secret = randomHex(32)) => {
  const seeds = new Array(length + 1)
  seeds[length] = secret
  for (let k = length; k > 0; k--) seeds[k - 1] = sha256Hex(seeds[k])
  return seeds
}

export const verifyChainLink = (seed, previousHash) => sha256Hex(seed) === previousHash

export const verifyCrashRound = ({ seed, previousHash, salt, houseEdge, crashPoint }) => {
  const computed = crashPointFromSeed(seed, salt, houseEdge)
  const chainOk = verifyChainLink(seed, previousHash)
  return { chainOk, computedCrashPoint: computed, crashPointOk: computed === crashPoint, valid: chainOk && computed === crashPoint }
}
