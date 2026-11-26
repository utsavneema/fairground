import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors } from '#src/errors/app.error.js'

export class GetMeService extends ServiceBase {
  static schema = { type: 'object', required: ['userId'], properties: { userId: { type: 'string', format: 'uuid' } }, additionalProperties: false }

  async run () {
    const { rows } = await this.ctx.db.query(
      'SELECT u.id, u.username, u.role, w.balance FROM users u JOIN wallets w ON w.user_id = u.id WHERE u.id = $1',
      [this.args.userId]
    )
    if (!rows.length) throw errors.unauthorized('Account no longer exists')
    const { balance, ...user } = rows[0]
    return { user, balance }
  }
}
