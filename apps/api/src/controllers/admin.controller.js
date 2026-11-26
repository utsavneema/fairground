import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { adminSchemas } from '#src/schemas/admin.schema.js'
import { ListSettingsService } from '#src/services/admin/listSettings.service.js'
import { UpdateSettingService } from '#src/services/admin/updateSetting.service.js'
import { GetStatsService } from '#src/services/admin/getStats.service.js'

export class AdminController {
  static async listSettings (req, res) {
    const result = await ListSettingsService.run({}, createContext({ log: req.log }))
    send(res, 200, result, adminSchemas.listSettings.response)
  }

  static async updateSetting (req, res) {
    const result = await UpdateSettingService.run({ ...req.valid.body, game: req.valid.params.game }, createContext({ log: req.log }))
    send(res, 200, result, adminSchemas.updateSetting.response)
  }

  static async stats (req, res) {
    const result = await GetStatsService.run({}, createContext({ log: req.log }))
    send(res, 200, result, adminSchemas.stats.response)
  }
}
