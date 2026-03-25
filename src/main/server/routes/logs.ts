import { Router } from 'express'
import { logBuffer, type LogLevel, type LogSource, type LogEntry } from '../lib/logger'

export function logsRoutes(): Router {
  const router = Router()

  // GET /api/logs?since=<iso>&level=<level>&source=<source>
  router.get('/', (req, res) => {
    const since = req.query.since as string | undefined
    const level = req.query.level as LogLevel | undefined
    const source = req.query.source as LogSource | undefined

    const entries = logBuffer.getEntries({
      since,
      level,
      source,
      limit: since ? undefined : 100
    })

    res.json({ entries, total: logBuffer.size })
  })

  // GET /api/logs/stream — SSE endpoint
  router.get('/stream', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    })

    // Send initial keepalive
    res.write(':ok\n\n')

    const onEntry = (entry: LogEntry) => {
      res.write(`data: ${JSON.stringify(entry)}\n\n`)
    }

    logBuffer.on('entry', onEntry)

    // Keepalive every 30s to prevent connection timeout
    const keepalive = setInterval(() => {
      res.write(':keepalive\n\n')
    }, 30000)

    req.on('close', () => {
      logBuffer.off('entry', onEntry)
      clearInterval(keepalive)
    })
  })

  return router
}
