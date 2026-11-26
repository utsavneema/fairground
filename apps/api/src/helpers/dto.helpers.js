import { diceWinChance } from '@fairground/fairness'

// Row → API shape. The response schema is the final whitelist; these mappers are the first line.

export const toUser = (row) => ({ id: row.id, username: row.username, role: row.role })

export const toPublicRound = (row) => {
  if (!row) return null
  const crashed = row.status === 'crashed'
  return {
    id: row.id,
    status: row.status,
    bettingEndsAt: row.betting_ends_at,
    startedAt: row.started_at ?? null,
    crashedAt: row.crashed_at ?? null,
    crashPoint: crashed ? row.crash_point : null,
    seed: crashed ? (row.seed ?? null) : null,
    houseEdge: row.house_edge,
    chainId: row.chain_id,
    chainPosition: row.chain_position
  }
}

export const toPublicBet = (row) => ({
  id: row.id,
  roundId: row.round_id,
  username: row.username,
  amount: row.amount,
  autoCashout: row.auto_cashout ?? null,
  status: row.status,
  cashoutMultiplier: row.cashout_multiplier ?? null,
  payout: row.payout ?? null
})

export const toDiceBet = (row) => ({
  id: row.id,
  amount: row.amount,
  target: row.target,
  direction: row.direction,
  roll: row.roll,
  winChance: diceWinChance(row.target, row.direction),
  multiplier: row.multiplier,
  payout: row.payout,
  won: row.won,
  nonce: row.nonce,
  clientSeed: row.client_seed,
  serverSeedHash: row.server_seed_hash,
  serverSeed: row.revealed_server_seed ?? null,
  createdAt: row.created_at
})

export const toSetting = (row) => ({
  game: row.game,
  enabled: row.enabled,
  minBet: row.min_bet,
  maxBet: row.max_bet,
  houseEdge: row.house_edge,
  config: row.config ?? {}
})
