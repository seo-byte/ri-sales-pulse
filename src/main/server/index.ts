import express from 'express'
import cors from 'cors'
import type Database from 'better-sqlite3'
import type { AppConfig } from './lib/env'
import { apiRouter, type ApiContext } from './routes/api'
import { createLogger } from './lib/logger'

const log = createLogger('server')

export function createApp(
  db: Database.Database,
  config: AppConfig
): { app: express.Application; context: ApiContext } {
  const app = express()

  app.use(cors({ origin: true }))
  app.use(express.json())

  const { router, context } = apiRouter(db, config)
  app.use('/api', router)

  log.info('Express app created')

  return { app, context }
}
