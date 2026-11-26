import { hmacSha256Hex, sha256Hex, unitFromHex } from './hash.js'

export const DICE_MIN_TARGET = 2
export const DICE_MAX_TARGET = 98
const OUTCOMES = 10000 // rolls 0.00 ... 99.99

// Roll in [0.00, 99.99] with 10,000 equally likely outcomes.
export const diceRoll = (serverSeed, clientSeed, nonce) => {
  const unit = unitFromHex(hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}`))
  return Math.floor(unit * OUTCOMES) / 100
}

// Exact win chance from outcome counts. under: roll < target; over: roll > target.
export const diceWinChance = (target, direction) => {
  const winning = direction === 'under' ? target * 100 : (OUTCOMES - 1) - target * 100
  return winning / OUTCOMES
}

export const diceMultiplier = (target, direction, houseEdge) => {
  const chance = diceWinChance(target, direction)
  return Math.floor((10000 * (1 - houseEdge)) / chance) / 10000
}

export const diceIsWin = (roll, target, direction) => (direction === 'under' ? roll < target : roll > target)

export const verifyDiceRoll = ({ serverSeed, serverSeedHash, clientSeed, nonce, roll }) => {
  const computed = diceRoll(serverSeed, clientSeed, nonce)
  const hashOk = sha256Hex(serverSeed) === serverSeedHash
  return { hashOk, computedRoll: computed, rollOk: computed === roll, valid: hashOk && computed === roll }
}
