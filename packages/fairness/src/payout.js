// Money is integer minor units (100 = 1.00 credit). Multipliers are scaled to integers and
// multiplied with BigInt so large stakes never lose precision to floating point.
const MULTIPLIER_SCALE = 10000

export const payoutFor = (amount, multiplier) => {
  const scaled = BigInt(Math.round(multiplier * MULTIPLIER_SCALE))
  return Number((BigInt(amount) * scaled) / BigInt(MULTIPLIER_SCALE))
}
