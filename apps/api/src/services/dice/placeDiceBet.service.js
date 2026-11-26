import { diceIsWin, diceMultiplier, diceRoll, payoutFor } from '@fairground/fairness'
import { ServiceBase } from '#src/libs/serviceBase.js'
import { assertBetAllowed, getGameSettings } from '#src/helpers/settings.helpers.js'
import { credit, debit } from '#src/helpers/wallet.helpers.js'
import { lockActiveSeed } from '#src/helpers/dice.helpers.js'
import { toDiceBet } from '#src/helpers/dto.helpers.js'

export class PlaceDiceBetService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['userId', 'amount', 'target', 'direction'],
    properties: {
      userId: { type: 'string', format: 'uuid' },
      amount: { type: 'integer', minimum: 1 },
      target: { type: 'integer', minimum: 2, maximum: 98 },
      direction: { type: 'string', enum: ['over', 'under'] }
    },
    additionalProperties: false
  }

  static transactional = true

  async run () {
    const { userId, amount, target, direction } = this.args
    const setting = await getGameSettings(this.ctx, 'dice')
    assertBetAllowed(setting, amount)

    // Locking the seed row serialises this player's rolls: each nonce is used exactly once.
    const seed = await lockActiveSeed(this.ctx, userId)
    const nonce = seed.nonce
    const roll = diceRoll(seed.server_seed, seed.client_seed, nonce)
    const multiplier = diceMultiplier(target, direction, setting.houseEdge)
    const won = diceIsWin(roll, target, direction)
    const payout = won ? payoutFor(amount, multiplier) : 0

    await this.ctx.db.query('UPDATE dice_seeds SET nonce = nonce + 1 WHERE id = $1', [seed.id])
    const { rows } = await this.ctx.db.query(
      `INSERT INTO dice_bets (user_id, seed_id, nonce, amount, target, direction, roll, multiplier, payout, won)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [userId, seed.id, nonce, amount, target, direction, roll, multiplier, payout, won]
    )
    const bet = rows[0]

    let balance = await debit(this.ctx, { userId, amount, refType: 'dice_bet', refId: bet.id })
    if (payout > 0) balance = await credit(this.ctx, { userId, amount: payout, kind: 'win', refType: 'dice_bet', refId: bet.id })

    return { bet: toDiceBet({ ...bet, client_seed: seed.client_seed, server_seed_hash: seed.server_seed_hash }), balance }
  }
}
