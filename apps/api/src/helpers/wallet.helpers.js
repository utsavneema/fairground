import { errors } from '#src/errors/app.error.js'
import { userRoom } from '#src/libs/emitter.js'

const notifyBalance = (ctx, userId, balance) => {
  ctx.afterCommit(() => ctx.emitter.toRoom('/user', userRoom(userId), 'wallet:balance', { balance }))
}

const writeLedger = (ctx, { userId, kind, amount, balanceAfter, refType, refId }) => ctx.db.query(
  `INSERT INTO ledger_entries (user_id, kind, amount, balance_after, ref_type, ref_id)
   VALUES ($1, $2, $3, $4, $5, $6)`,
  [userId, kind, amount, balanceAfter, refType, String(refId)]
)

/**
 * Debit in one conditional statement: the row lock taken by UPDATE plus `balance >= $2` means
 * two concurrent bets can never both pass a stale balance check and overdraw the wallet.
 * Must run inside a transaction so the ledger row and the balance change commit together.
 */
export const debit = async (ctx, { userId, amount, refType, refId }) => {
  const { rows } = await ctx.db.query(
    `UPDATE wallets SET balance = balance - $2, updated_at = now()
     WHERE user_id = $1 AND balance >= $2 RETURNING balance`,
    [userId, amount]
  )
  if (!rows.length) throw errors.unprocessable('INSUFFICIENT_FUNDS', 'Not enough credits for this bet')
  const balance = rows[0].balance
  await writeLedger(ctx, { userId, kind: 'bet', amount: -amount, balanceAfter: balance, refType, refId })
  notifyBalance(ctx, userId, balance)
  return balance
}

/** Credit. The ledger's unique (kind, ref_type, ref_id) key aborts the transaction on a double pay. */
export const credit = async (ctx, { userId, amount, kind, refType, refId }) => {
  const { rows } = await ctx.db.query(
    'UPDATE wallets SET balance = balance + $2, updated_at = now() WHERE user_id = $1 RETURNING balance',
    [userId, amount]
  )
  if (!rows.length) throw errors.notFound('WALLET_NOT_FOUND', 'Wallet not found')
  const balance = rows[0].balance
  if (amount > 0) await writeLedger(ctx, { userId, kind, amount, balanceAfter: balance, refType, refId })
  notifyBalance(ctx, userId, balance)
  return balance
}

export const getBalance = async (ctx, userId) => {
  const { rows } = await ctx.db.query('SELECT balance FROM wallets WHERE user_id = $1', [userId])
  if (!rows.length) throw errors.notFound('WALLET_NOT_FOUND', 'Wallet not found')
  return rows[0].balance
}
