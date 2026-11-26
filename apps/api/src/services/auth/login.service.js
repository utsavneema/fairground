import bcrypt from 'bcryptjs'
import { ServiceBase } from '#src/libs/serviceBase.js'
import { errors } from '#src/errors/app.error.js'

// Compared against when the user does not exist, so response time doesn't reveal valid usernames.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', 10)

export class LoginService extends ServiceBase {
  static schema = {
    type: 'object',
    required: ['username', 'password'],
    properties: { username: { type: 'string' }, password: { type: 'string' } },
    additionalProperties: false
  }

  async run () {
    const { username, password } = this.args
    const { rows } = await this.ctx.db.query(
      'SELECT id, username, role, password_hash FROM users WHERE username = $1',
      [username.toLowerCase()]
    )
    const user = rows[0]
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH)
    if (!user || !ok) throw errors.unauthorized('Invalid username or password')
    return { id: user.id, username: user.username, role: user.role }
  }
}
