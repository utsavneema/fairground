import { ServiceBase } from '#src/libs/serviceBase.js'
import { getGameSettings } from '#src/helpers/settings.helpers.js'

export class ListGamesService extends ServiceBase {
  async run () {
    const games = await Promise.all(['crash', 'dice'].map((game) => getGameSettings(this.ctx, game)))
    return { games: games.map(({ game, enabled, minBet, maxBet, houseEdge }) => ({ game, enabled, minBet, maxBet, houseEdge })) }
  }
}
