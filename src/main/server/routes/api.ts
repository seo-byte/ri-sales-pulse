import { Router } from 'express'
import type Database from 'better-sqlite3'
import type { AppConfig } from '../lib/env'
import { GHLClient } from '../services/ghl-client'
import { SyncEngine } from '../services/sync-engine'
import { dashboardRoutes } from './dashboard'
import { syncRoutes } from './sync'
import { configRoutes } from './config'
import { logsRoutes } from './logs'
import { recordsRoutes } from './records'
import { debugRoutes } from './debug'
import { createLogger } from '../lib/logger'

const log = createLogger('api')

export interface ApiContext {
  syncEngine: SyncEngine
}

export function apiRouter(db: Database.Database, config: AppConfig): { router: Router; context: ApiContext } {
  const router = Router()

  const ghl = new GHLClient({
    apiKey: config.GHL_API_KEY,
    locationId: config.GHL_LOCATION_ID
  })

  const syncEngine = new SyncEngine(db, ghl, config)

  router.use('/dashboard', dashboardRoutes(db, syncEngine))
  router.use('/sync', syncRoutes(syncEngine))
  router.use('/config', configRoutes(ghl))
  router.use('/logs', logsRoutes())
  router.use('/records', recordsRoutes(db))
  router.use('/debug', debugRoutes(config))

  // Health check
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() })
  })

  log.info('API routes registered')

  return { router, context: { syncEngine } }
}
