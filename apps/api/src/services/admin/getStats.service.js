import { ServiceBase } from '#src/libs/serviceBase.js'

export class GetStatsService extends ServiceBase {
  async run () {
    const { db } = this.ctx
    const [crash, dice, rounds, players] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS bets, COALESCE(SUM(amount), 0)::bigint AS wagered, COALESCE(SUM(payout), 0)::bigint AS paid_out
                FROM crash_bets WHERE status <> 'active'`),
      db.query(`SELECT COUNT(*)::int AS bets, COALESCE(SUM(amount), 0)::bigint AS wagered, COALESCE(SUM(payout), 0)::bigint AS paid_out
                FROM dice_bets`),
      db.query(`SELECT COUNT(*)::int AS rounds, ROUND(AVG(crash_point), 2) AS avg FROM crash_rounds WHERE status = 'crashed'`),
      db.query(`SELECT COUNT(*)::int AS players FROM users WHERE role = 'player'`)
    ])

    const toGame = (game, row) => ({
      game,
      bets: row.bets,
      wagered: row.wagered,
      paidOut: row.paid_out,
      rtp: row.wagered > 0 ? Number((row.paid_out / row.wagered).toFixed(4)) : null,
      profit: row.wagered - row.paid_out
    })

    return {
      games: [toGame('crash', crash.rows[0]), toGame('dice', dice.rows[0])],
      crash: { rounds: rounds.rows[0].rounds, avgCrashPoint: rounds.rows[0].avg },
      players: players.rows[0].players
    }
  }
}
