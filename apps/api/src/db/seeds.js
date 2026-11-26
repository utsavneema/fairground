import { RegisterService } from '#src/services/auth/register.service.js'

export const DEFAULT_SETTINGS = [
  { game: 'crash', minBet: 100, maxBet: 100000, houseEdge: 0.01, config: { bettingWindowMs: 7000, cooldownMs: 3000 } },
  { game: 'dice', minBet: 100, maxBet: 100000, houseEdge: 0.01, config: {} }
]

export const seedGameSettings = async (db) => {
  for (const s of DEFAULT_SETTINGS) {
    await db.query(
      `INSERT INTO game_settings (game, min_bet, max_bet, house_edge, config)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (game) DO NOTHING`,
      [s.game, s.minBet, s.maxBet, s.houseEdge, s.config]
    )
  }
}

export const seedDemoUsers = async (ctx, adminPassword) => {
  const users = [
    { username: 'admin', password: adminPassword, role: 'admin' },
    { username: 'alice', password: 'password123', role: 'player' },
    { username: 'bob', password: 'password123', role: 'player' }
  ]
  for (const user of users) {
    const { rows } = await ctx.db.query('SELECT 1 FROM users WHERE username = $1', [user.username])
    if (!rows.length) await RegisterService.run(user, ctx)
  }
}
