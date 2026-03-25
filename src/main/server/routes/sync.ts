import { Router } from 'express'
import type { SyncEngine, SyncTarget } from '../services/sync-engine'

const VALID_TARGETS: SyncTarget[] = ['all', 'contacts', 'opportunities', 'messages', 'pipelines', 'users', 'pulse']

export function syncRoutes(syncEngine: SyncEngine): Router {
  const router = Router()

  router.get('/status', (_req, res) => {
    res.json(syncEngine.getStatus())
  })

  // POST /api/sync/trigger?target=all|contacts|opportunities|messages
  router.post('/trigger', async (req, res) => {
    try {
      const target = (req.query.target as SyncTarget) ?? (req.body?.target as SyncTarget) ?? 'all'
      if (!VALID_TARGETS.includes(target)) {
        res.status(400).json({ error: `Invalid target. Must be one of: ${VALID_TARGETS.join(', ')}` })
        return
      }
      const result = await syncEngine.runSync(target)
      res.json(result)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      res.status(500).json({ error: message })
    }
  })

  // POST /api/sync/start
  router.post('/start', async (_req, res) => {
    await syncEngine.start()
    res.json(syncEngine.getStatus())
  })

  // POST /api/sync/stop
  router.post('/stop', (_req, res) => {
    syncEngine.stop()
    res.json(syncEngine.getStatus())
  })

  // POST /api/sync/interval { ms: number }
  router.post('/interval', (req, res) => {
    const ms = parseInt(req.body?.ms, 10)
    if (!ms || ms < 60000) {
      res.status(400).json({ error: 'Interval must be at least 60000ms (1 minute)' })
      return
    }
    syncEngine.setInterval(ms)
    res.json(syncEngine.getStatus())
  })

  // GET /api/sync/pulse-config
  router.get('/pulse-config', (_req, res) => {
    res.json(syncEngine.getPulseConfig())
  })

  // POST /api/sync/pulse-config { dryRun: boolean, enabled: boolean }
  router.post('/pulse-config', (req, res) => {
    const { dryRun, enabled } = req.body ?? {}
    if (typeof dryRun === 'boolean') syncEngine.setPulseDryRun(dryRun)
    if (typeof enabled === 'boolean') syncEngine.setPulseEnabled(enabled)
    res.json(syncEngine.getPulseConfig())
  })

  return router
}
