import { Router } from 'express'
import type { GHLClient } from '../services/ghl-client'

export function configRoutes(ghl: GHLClient): Router {
  const router = Router()

  router.get('/connection-test', async (_req, res) => {
    const result = await ghl.testConnection()
    res.json(result)
  })

  return router
}
