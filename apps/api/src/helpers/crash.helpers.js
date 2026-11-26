import { generateChain, payoutFor, randomHex } from '@fairground/fairness'
import { credit } from '#src/helpers/wallet.helpers.js'
import { toPublicBet } from '#src/helpers/dto.helpers.js'

export const CRASH_NAMESPACE = '/crash'

/**
 * Round row plus its seed. The seed is selected in SQL only for crashed rounds, so a live
 * round's seed never even reaches application memory on this path.
 */
export const loadRound = async (ctx, where = 'TRUE', params = [], lock = '') => {
  const { rows } = await ctx.db.query(
    `SELECT r.*, CASE WHEN r.status = 'crashed' THEN s.seed END AS seed
     FROM crash_rounds r
     JOIN crash_seeds s ON s.chain_id = r.chain_id AND s.position = r.chain_position
     WHERE ${where}
     ORDER BY r.id DESC LIMIT 1 ${lock}`,
    params
  )
  return rows[0] ?? null
}

/** Round row only (no seed join), for state transitions that need a row lock. */
export const lockLatestRound = async (ctx, mode = 'FOR SHARE') => {
  const { rows } = await ctx.db.query(`SELECT * FROM crash_rounds ORDER BY id DESC LIMIT 1 ${mode}`)
  return rows[0] ?? null
}

export const createChain = async (ctx, length) => {
  const seeds = generateChain(length)
  const salt = randomHex(16)
  await ctx.db.query('UPDATE crash_chains SET active = false WHERE active')
  const { rows } = await ctx.db.query(
    'INSERT INTO crash_chains (terminating_hash, salt, length) VALUES ($1, $2, $3) RETURNING *',
    [seeds[0], salt, length]
  )
  const chain = rows[0]
  // One round trip: positions are the array ordinal minus one (position 0 = terminating hash).
  await ctx.db.query(
    `INSERT INTO crash_seeds (chain_id, position, seed)
     SELECT $1, ord - 1, seed FROM unnest($2::text[]) WITH ORDINALITY AS t(seed, ord)`,
    [chain.id, seeds]
  )
  ctx.log.info({ chainId: chain.id, length, terminatingHash: chain.terminating_hash }, 'created crash hash chain')
  return chain
}

export const getActiveChain = async (ctx) => {
  const { rows } = await ctx.db.query('SELECT * FROM crash_chains WHERE active LIMIT 1')
  return rows[0] ?? null
}

/** Marks one bet cashed out at `multiplier` and pays it. Returns null if it was already settled. */
export const settleCashout = async (ctx, bet, multiplier) => {
  const payout = payoutFor(bet.amount, multiplier)
  const { rows } = await ctx.db.query(
    `UPDATE crash_bets SET status = 'cashed_out', cashout_multiplier = $2, payout = $3, settled_at = $4
     WHERE id = $1 AND status = 'active' RETURNING *`,
    [bet.id, multiplier, payout, ctx.now().toISOString()]
  )
  if (!rows.length) return null
  const balance = await credit(ctx, { userId: bet.user_id, amount: payout, kind: 'win', refType: 'crash_bet', refId: bet.id })
  const settled = { ...rows[0], username: bet.username }
  ctx.afterCommit(() => ctx.emitter.broadcast(CRASH_NAMESPACE, 'bet:cashedOut', { bet: toPublicBet(settled), serverTime: Date.now() }))
  return { bet: settled, balance }
}

/** Settles every active auto-cash-out bet whose target is <= upTo and below the crash point. */
export const settleAutoCashouts = async (ctx, round, upTo) => {
  const { rows: bets } = await ctx.db.query(
    `SELECT b.*, u.username FROM crash_bets b JOIN users u ON u.id = b.user_id
     WHERE b.round_id = $1 AND b.status = 'active' AND b.auto_cashout IS NOT NULL
       AND b.auto_cashout <= $2 AND b.auto_cashout < $3
     ORDER BY b.id FOR UPDATE OF b`,
    [round.id, upTo, round.crash_point]
  )
  const settled = []
  for (const bet of bets) {
    const result = await settleCashout(ctx, bet, bet.auto_cashout)
    if (result) settled.push(result.bet)
  }
  return settled
}
