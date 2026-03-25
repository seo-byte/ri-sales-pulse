import { useState, useEffect } from 'react'
import { apiFetch } from '@/lib/api'

export interface RecordStats {
  pipelines: number
  stages: number
  opportunities: number
  users: number
  contacts: number
  messages: number
}

export function useRecordStats(pollIntervalMs: number = 10000) {
  const [stats, setStats] = useState<RecordStats | null>(null)

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const data = await apiFetch<RecordStats>('/records/stats')
        setStats(data)
      } catch {
        // Silently fail — sidebar badges are non-critical
      }
    }

    fetchStats()
    const interval = setInterval(fetchStats, pollIntervalMs)
    return () => clearInterval(interval)
  }, [pollIntervalMs])

  return stats
}
