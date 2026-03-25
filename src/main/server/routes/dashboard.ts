import { Router } from 'express'
import type Database from 'better-sqlite3'
import type { SyncEngine } from '../services/sync-engine'
import { getOpportunityCount, getTotalPipelineValue } from '../db/queries/opportunities'
import { getContactCount } from '../db/queries/contacts'
import { getUserCount } from '../db/queries/users'
import { getConfig } from '../db/queries/engine-config'
import { getTotalMessageCount } from '../db/queries/messages'

export function dashboardRoutes(db: Database.Database, syncEngine: SyncEngine): Router {
  const router = Router()

  router.get('/status', (_req, res) => {
    const counts = {
      opportunities: getOpportunityCount(db),
      contacts: getContactCount(db),
      users: getUserCount(db),
      activityLogs: (
        db.prepare<[], { count: number }>('SELECT COUNT(*) as count FROM activity_log').get()
      )!.count,
      totalPipelineValue: getTotalPipelineValue(db),
      messages: getTotalMessageCount(db)
    }

    const lastSyncAt = getConfig(db, 'last_sync_at')
    const engineStatus = syncEngine.getStatus()

    res.json({ counts, lastSyncAt, engineStatus })
  })

  return router
}
