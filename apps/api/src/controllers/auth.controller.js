import { createContext } from '#src/libs/context.js'
import { send } from '#src/helpers/response.helpers.js'
import { signToken } from '#src/helpers/token.helpers.js'
import { authSchemas } from '#src/schemas/auth.schema.js'
import { RegisterService } from '#src/services/auth/register.service.js'
import { LoginService } from '#src/services/auth/login.service.js'
import { GetMeService } from '#src/services/auth/getMe.service.js'

export class AuthController {
  static async register (req, res) {
    const { user } = await RegisterService.run(req.valid.body, createContext({ log: req.log }))
    send(res, 201, { token: signToken(user), user }, authSchemas.register.response)
  }

  static async login (req, res) {
    const user = await LoginService.run(req.valid.body, createContext({ log: req.log }))
    send(res, 200, { token: signToken(user), user }, authSchemas.login.response)
  }

  static async me (req, res) {
    const result = await GetMeService.run({ userId: req.user.id }, createContext({ log: req.log }))
    send(res, 200, result, authSchemas.me.response)
  }
}
