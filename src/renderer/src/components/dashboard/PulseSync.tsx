import { useState, useEffect, useCallback } from 'react'
import { Zap, RefreshCw, Play, Square } from 'lucide-react'
import { apiFetch } from '@/lib/api'

interface PulseConfig {
  enabled: boolean
  dryRun: boolean
  pulsePipelineId: string
  sourcePipelineIds: string[]
}

interface PulseStats {
  total: number
  byStatus: { status: string; count: number }[]
  byStage: { stage: string; count: number }[]
}

export function PulseSync() {
  const [config, setConfig] = useState<PulseConfig | null>(null)
  const [stats, setStats] = useState<PulseStats | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)

  const fetchData = useCallback(() => {
    apiFetch<PulseConfig>('/sync/pulse-config').then(setConfig).catch(() => {})
    apiFetch<PulseStats>('/records/pulse-log/stats').then(setStats).catch(() => {})
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const handleSync = async () => {
    setSyncing(true)
    setSyncMessage(null)
    try {
      const result = await apiFetch<{ success?: boolean; error?: string }>('/sync/trigger?target=pulse', { method: 'POST' })
      if (result.error) {
        setSyncMessage(result.error)
      } else {
        setSyncMessage(result.success ? 'Sync complete' : 'Done')
        fetchData()
      }
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Sync failed')
    }
    finally { setSyncing(false); setTimeout(() => setSyncMessage(null), 5000) }
  }

  const toggleDryRun = async () => {
    if (!config) return
    setToggling(true)
    try {
      const updated = await apiFetch<PulseConfig>('/sync/pulse-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun: !config.dryRun })
      })
      setConfig(updated)
    } catch { /* ignore */ }
    finally { setToggling(false) }
  }

  const toggleEnabled = async () => {
    if (!config) return
    setToggling(true)
    try {
      const updated = await apiFetch<PulseConfig>('/sync/pulse-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !config.enabled })
      })
      setConfig(updated)
    } catch { /* ignore */ }
    finally { setToggling(false) }
  }

  const statusCount = (s: string) => stats?.byStatus.find((r) => r.status === s)?.count ?? 0

  const configured = config && config.pulsePipelineId

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-medium text-[var(--muted-foreground)]">Pulse Pipeline</h2>
        <Zap className="h-4 w-4 text-yellow-500" />
      </div>

      {!configured ? (
        <p className="text-xs text-[var(--muted-foreground)]">
          Not configured. Set <code className="bg-[var(--muted)] px-1 rounded text-[10px]">GHL_PULSE_PIPELINE_ID</code> in .env
        </p>
      ) : (
        <div className="space-y-3">
          {/* Status toggles */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleEnabled}
              disabled={toggling}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                config.enabled
                  ? 'bg-green-100 text-green-700 border-green-200'
                  : 'bg-red-100 text-red-700 border-red-200'
              }`}
            >
              {config.enabled ? <Play className="h-2.5 w-2.5" /> : <Square className="h-2.5 w-2.5" />}
              {config.enabled ? 'Enabled' : 'Disabled'}
            </button>

            <button
              onClick={toggleDryRun}
              disabled={toggling}
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                config.dryRun
                  ? 'bg-blue-100 text-blue-700 border-blue-200'
                  : 'bg-orange-100 text-orange-700 border-orange-200'
              }`}
            >
              {config.dryRun ? 'Dry Run' : 'LIVE'}
            </button>
          </div>

          {/* Stats */}
          {stats && stats.total > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <span className="text-[var(--muted-foreground)]">Total mapped</span>
              <span className="font-medium text-right">{stats.total}</span>

              <span className="text-[var(--muted-foreground)]">Synced</span>
              <span className="font-medium text-right text-green-600">{statusCount('synced')}</span>

              <span className="text-[var(--muted-foreground)]">Dry run</span>
              <span className="font-medium text-right text-blue-600">{statusCount('dry_run')}</span>

              {statusCount('error') > 0 && <>
                <span className="text-[var(--muted-foreground)]">Errors</span>
                <span className="font-medium text-right text-red-600">{statusCount('error')}</span>
              </>}
            </div>
          )}

          {/* Stage breakdown */}
          {stats && stats.byStage.length > 0 && (
            <div className="border-t border-[var(--border)] pt-2 space-y-1">
              <p className="text-[10px] font-medium text-[var(--muted-foreground)] uppercase tracking-wide">By Stage</p>
              {stats.byStage.map((s) => (
                <div key={s.stage} className="flex justify-between text-xs">
                  <span className="text-[var(--muted-foreground)]">{s.stage}</span>
                  <span className="font-medium">{s.count}</span>
                </div>
              ))}
            </div>
          )}

          {/* Sync message */}
          {syncMessage && (
            <p className={`text-[11px] ${syncMessage.includes('fail') || syncMessage.includes('error') || syncMessage.includes('progress') ? 'text-red-500' : 'text-green-600'}`}>
              {syncMessage}
            </p>
          )}

          {/* Sync button */}
          <button
            onClick={handleSync}
            disabled={syncing || !config.enabled}
            className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Running...' : 'Run Pulse Sync'}
          </button>
        </div>
      )}
    </div>
  )
}
