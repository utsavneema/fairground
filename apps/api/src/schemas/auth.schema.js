import { money, object, user } from '#src/schemas/common.schema.js'

const credentials = object({
  username: { type: 'string', pattern: '^[A-Za-z0-9_]{3,20}$' },
  // bcrypt ignores bytes past 72, so longer passwords would silently be truncated.
  password: { type: 'string', minLength: 8, maxLength: 72 }
})

export const authSchemas = {
  register: { request: { body: credentials }, response: object({ token: { type: 'string' }, user }) },
  login: { request: { body: credentials }, response: object({ token: { type: 'string' }, user }) },
  me: { response: object({ user, balance: money }) }
}
