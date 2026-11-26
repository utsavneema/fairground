import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { pinoHttp } from 'pino-http'
import { config } from '#src/config/env.js'
import { logger } from '#src/libs/logger.js'
import { pool } from '#src/libs/db.js'
import { redis } from '#src/libs/redis.js'
import { apiRouter } from '#src/routes/index.routes.js'
import { errorMiddleware, notFoundMiddleware } from '#src/middlewares/error.middleware.js'

export const createApp = () => {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: config.CORS_ORIGIN }))
  app.use(express.json({ limit: '16kb' }))
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }))

  app.get('/health', async (req, res) => {
    await Promise.all([pool.query('SELECT 1'), redis.ping()])
    res.json({ status: 'ok' })
  })

  app.use('/api/v1', apiRouter)
  app.use(notFoundMiddleware)
  app.use(errorMiddleware)
  return app
}
