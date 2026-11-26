import { randomHex, sha256Hex } from '@fairground/fairness'

export const createDiceSeed = async (ctx, userId, clientSeed = randomHex(8)) => {
  const serverSeed = randomHex(32)
  const { rows } = await ctx.db.query(
    `INSERT INTO dice_seeds (user_id, server_seed, server_seed_hash, client_seed)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [userId, serverSeed, sha256Hex(serverSeed), clientSeed]
  )
  return rows[0]
}

/** Active seed row, locked so concurrent rolls get distinct nonces. Created on first use. */
export const lockActiveSeed = async (ctx, userId) => {
  const { rows } = await ctx.db.query('SELECT * FROM dice_seeds WHERE user_id = $1 AND active FOR UPDATE', [userId])
  return rows[0] ?? createDiceSeed(ctx, userId)
}
