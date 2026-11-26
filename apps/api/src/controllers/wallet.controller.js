import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { walletSchemas } from '#src/schemas/wallet.schema.js'
import { GetWalletService } from '#src/services/wallet/getWallet.service.js'
import { ListLedgerService } from '#src/services/wallet/listLedger.service.js'
import { ClaimFaucetService } from '#src/services/wallet/claimFaucet.service.js'

export class WalletController {
  static async balance (req, res) {
    const result = await GetWalletService.run({ userId: req.user.id }, createContext({ log: req.log }))
    send(res, 200, result, walletSchemas.balance.response)
  }

  static async ledger (req, res) {
    const result = await ListLedgerService.run({ userId: req.user.id, ...req.valid.query }, createContext({ log: req.log }))
    send(res, 200, result, walletSchemas.ledger.response)
  }

  static async faucet (req, res) {
    const result = await ClaimFaucetService.run({ userId: req.user.id }, createContext({ log: req.log }))
    send(res, 200, result, walletSchemas.faucet.response)
  }
}
