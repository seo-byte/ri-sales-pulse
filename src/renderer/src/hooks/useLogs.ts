import { useState, useEffect, useRef, useCallback } from 'react'

export type LogLevel = 'INFO' | 'WARN' | 'ERROR'
export type LogSource =
  | 'sync-engine'
  | 'sync-pipelines'
  | 'sync-users'
  | 'sync-contacts'
  | 'sync-opportunities'
  | 'sync-conversations'
  | 'api'
  | 'write-back'
  | 'server'
  | 'database'
  | 'ghl-client'

export interface LogEntry {
  id: number
  timestamp: string
  level: LogLevel
  source: LogSource
  message: string
}

const API_BASE = 'http://localhost:3001/api'

export function useLogs() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [totalOnServer, setTotalOnServer] = useState(0)
  const eventSourceRef = useRef<EventSource | null>(null)

  // Fetch initial batch, then connect SSE
  useEffect(() => {
    let cancelled = false

    async function fetchInitial() {
      try {
        const res = await fetch(`${API_BASE}/logs`)
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled) {
          setEntries(data.entries)
          setTotalOnServer(data.total)
        }
      } catch {
        // Server may not be ready yet
      }
    }

    fetchInitial().then(() => {
      if (cancelled) return

      const es = new EventSource(`${API_BASE}/logs/stream`)
      eventSourceRef.current = es

      es.onmessage = (event) => {
        try {
          const entry: LogEntry = JSON.parse(event.data)
          setEntries((prev) => [...prev, entry])
          setTotalOnServer((prev) => prev + 1)
        } catch {
          // Ignore parse errors (keepalive comments etc.)
        }
      }

      es.onerror = () => {
        // EventSource auto-reconnects, no action needed
      }
    })

    return () => {
      cancelled = true
      eventSourceRef.current?.close()
      eventSourceRef.current = null
    }
  }, [])

  const clearLocal = useCallback(() => {
    setEntries([])
  }, [])

  return { entries, totalOnServer, clearLocal }
}
