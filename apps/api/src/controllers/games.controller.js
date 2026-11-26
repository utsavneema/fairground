import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { gamesSchemas } from '#src/schemas/games.schema.js'
import { ListGamesService } from '#src/services/games/listGames.service.js'

export class GamesController {
  static async list (req, res) {
    const result = await ListGamesService.run({}, createContext({ log: req.log }))
    send(res, 200, result, gamesSchemas.list.response)
  }
}
