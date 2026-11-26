import http from 'node:http'
import { config } from '#src/config/env.js'
import { logger } from '#src/libs/logger.js'
import { pool } from '#src/libs/db.js'
import { redis } from '#src/libs/redis.js'
import { createApp } from '#src/app.js'
import { attachSocketServer } from '#src/sockets/socket.server.js'

const server = http.createServer(createApp())
const sockets = attachSocketServer(server)

server.listen(config.PORT, () => logger.info({ port: config.PORT }, 'api listening'))

const shutdown = async (signal) => {
  logger.info({ signal }, 'shutting down api')
  await sockets.close()
  server.close()
  await pool.end()
  redis.disconnect()
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
