import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { toPublicBet } from '#src/helpers/dto.helpers.js'
import { crashSchemas } from '#src/schemas/crash.schema.js'
import { GetCrashStateService } from '#src/services/crash/getCrashState.service.js'
import { PlaceCrashBetService } from '#src/services/crash/placeCrashBet.service.js'
import { CashoutService } from '#src/services/crash/cashout.service.js'

export class CrashController {
  static async state (req, res) {
    const result = await GetCrashStateService.run(req.user ? { userId: req.user.id } : {}, createContext({ log: req.log }))
    send(res, 200, result, crashSchemas.state.response)
  }

  static async placeBet (req, res) {
    const { bet, balance } = await PlaceCrashBetService.run(
      { userId: req.user.id, username: req.user.username, ...req.valid.body },
      createContext({ log: req.log })
    )
    send(res, 201, { bet: toPublicBet(bet), balance }, crashSchemas.placeBet.response)
  }

  static async cashout (req, res) {
    const { bet, balance } = await CashoutService.run({ userId: req.user.id }, createContext({ log: req.log }))
    send(res, 200, { bet: toPublicBet(bet), balance }, crashSchemas.cashout.response)
  }
}
