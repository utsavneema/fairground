import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { diceSchemas } from '#src/schemas/dice.schema.js'
import { PlaceDiceBetService } from '#src/services/dice/placeDiceBet.service.js'
import { ListDiceBetsService } from '#src/services/dice/listDiceBets.service.js'
import { GetDiceSeedService } from '#src/services/dice/getDiceSeed.service.js'
import { RotateDiceSeedService } from '#src/services/dice/rotateDiceSeed.service.js'

export class DiceController {
  static async placeBet (req, res) {
    const result = await PlaceDiceBetService.run({ userId: req.user.id, ...req.valid.body }, createContext({ log: req.log }))
    send(res, 201, result, diceSchemas.placeBet.response)
  }

  static async listBets (req, res) {
    const result = await ListDiceBetsService.run({ userId: req.user.id, ...req.valid.query }, createContext({ log: req.log }))
    send(res, 200, result, diceSchemas.listBets.response)
  }

  static async seed (req, res) {
    const result = await GetDiceSeedService.run({ userId: req.user.id }, createContext({ log: req.log }))
    send(res, 200, result, diceSchemas.seed.response)
  }

  static async rotateSeed (req, res) {
    const result = await RotateDiceSeedService.run({ userId: req.user.id, ...req.valid.body }, createContext({ log: req.log }))
    send(res, 200, result, diceSchemas.rotateSeed.response)
  }
}
