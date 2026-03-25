import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '@/lib/api'

export interface DashboardData {
  counts: {
    opportunities: number
    contacts: number
    users: number
    activityLogs: number
    totalPipelineValue: number
    messages: number
  }
  lastSyncAt: string | null
  engineStatus: {
    running: boolean
    syncing: boolean
    lastSync: {
      startedAt: string
      completedAt: string
      durationMs: number
      success: boolean
      error?: string
      pipelines?: { pipelineName: string; stageCount: number }
      users?: { synced: number }
      opportunities?: { synced: number; contactIds: string[] }
      contacts?: { synced: number; skipped: number; total?: number }
      conversations?: { contactsProcessed: number; messagesSynced: number; contactsUpToDate?: number; errors: number }
    } | null
    progress: {
      step: number
      totalSteps: number
      label: string
      percent: number
    } | null
    nextSyncAt: string | null
    syncIntervalMs: number
  }
}

export function useDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    try {
      const result = await apiFetch<DashboardData>('/dashboard/status')
      setData(result)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch dashboard data')
    } finally {
      setLoading(false)
    }
  }, [])

  // Poll faster (2s) while syncing so progress bar and record counts update in near real-time
  const isSyncing = data?.engineStatus?.syncing ?? false
  const pollMs = isSyncing ? 2000 : 5000

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, pollMs)
    return () => clearInterval(interval)
  }, [fetchData, pollMs])

  return { data, loading, error, refresh: fetchData }
}
