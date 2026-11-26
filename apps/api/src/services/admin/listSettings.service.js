import { ServiceBase } from '#src/libs/serviceBase.js'
import { toSetting } from '#src/helpers/dto.helpers.js'

export class ListSettingsService extends ServiceBase {
  async run () {
    const { rows } = await this.ctx.db.query('SELECT * FROM game_settings ORDER BY game')
    return { settings: rows.map(toSetting) }
  }
}
