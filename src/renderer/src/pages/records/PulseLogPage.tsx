import { useState, useEffect, useCallback } from 'react'
import { Zap, Loader2, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { formatDateTime } from '@/lib/date'
import { EmptyState } from '@/components/shared/EmptyState'
import { SyncTimestamp } from '@/components/shared/SyncTimestamp'

interface PulseLogRow {
  id: number
  source_opp_id: string
  source_pipeline_id: string
  pulse_opp_id: string | null
  pulse_stage_name: string
  reason: string | null
  mapped_at: string
  written_at: string | null
  last_synced_at: string
  status: string
  error: string | null
  source_opp_name: string | null
  source_stage_name: string | null
  monetary_value: number | null
  opp_status: string | null
  contact_name: string | null
  source_pipeline_name: string | null
}

interface PulseLogResponse {
  logs: PulseLogRow[]
  total: number
  page: number
  limit: number
  totalPages: number
}

interface PulseStats {
  total: number
  byStatus: { status: string; count: number }[]
  byStage: { stage: string; count: number }[]
}

const STATUS_STYLES: Record<string, string> = {
  synced: 'bg-green-100 text-green-700',
  dry_run: 'bg-blue-100 text-blue-700',
  error: 'bg-red-100 text-red-700',
  pending: 'bg-yellow-100 text-yellow-700'
}

const STAGE_STYLES: Record<string, string> = {
  'Cold Lead': 'bg-blue-100 text-blue-700',
  'Warm Lead': 'bg-yellow-100 text-yellow-700',
  'Hot Lead': 'bg-red-100 text-red-700',
  'Opted Out': 'bg-gray-100 text-gray-500',
  'Sold': 'bg-green-100 text-green-700'
}

// Use shared formatDateTime from @/lib/date

export function PulseLogPage() {
  const [logs, setLogs] = useState<PulseLogRow[]>([])
  const [stats, setStats] = useState<PulseStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterStage, setFilterStage] = useState('')
  const limit = 50

  const fetchLogs = useCallback(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) })
    if (filterStatus) params.set('status', filterStatus)
    if (filterStage) params.set('stage', filterStage)

    apiFetch<PulseLogResponse>(`/records/pulse-log?${params}`)
      .then((data) => {
        setLogs(data.logs)
        setTotal(data.total)
        setTotalPages(data.totalPages)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [page, filterStatus, filterStage])

  const fetchStats = useCallback(() => {
    apiFetch<PulseStats>('/records/pulse-log/stats').then(setStats).catch(() => {})
  }, [])

  useEffect(() => { fetchLogs() }, [fetchLogs])
  useEffect(() => { fetchStats() }, [fetchStats])

  const handleSync = async () => {
    setSyncing(true)
    try {
      await apiFetch('/sync/trigger?target=pulse', { method: 'POST' })
      fetchLogs()
      fetchStats()
    } catch { /* ignore */ }
    finally { setSyncing(false) }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-(--muted-foreground)" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Zap className="h-5 w-5 text-yellow-500" />
          <div>
            <h2 className="text-xl font-semibold">Pulse Sync Log</h2>
            <p className="text-sm text-(--muted-foreground)">
              {total} mapping{total !== 1 ? 's' : ''} from source pipelines to Pulse
            </p>
          </div>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-md border border-(--border) bg-(--card) px-3 py-1.5 text-sm font-medium hover:bg-(--accent) disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing...' : 'Run Pulse Sync'}
        </button>
      </div>

      {/* Stats bar */}
      {stats && stats.total > 0 && (
        <div className="flex flex-wrap gap-2">
          {stats.byStatus.map((s) => (
            <button
              key={s.status}
              onClick={() => setFilterStatus(filterStatus === s.status ? '' : s.status)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border transition-all ${
                filterStatus === s.status ? 'ring-2 ring-offset-1 ring-blue-400' : ''
              } ${STATUS_STYLES[s.status] ?? 'bg-gray-100 text-gray-700'}`}
            >
              {s.status.replace('_', ' ')} <span className="font-bold">{s.count}</span>
            </button>
          ))}
          <span className="mx-2 border-l border-(--border)" />
          {stats.byStage.map((s) => (
            <button
              key={s.stage}
              onClick={() => setFilterStage(filterStage === s.stage ? '' : s.stage)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border transition-all ${
                filterStage === s.stage ? 'ring-2 ring-offset-1 ring-blue-400' : ''
              } ${STAGE_STYLES[s.stage] ?? 'bg-gray-100 text-gray-700'}`}
            >
              {s.stage} <span className="font-bold">{s.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* Table */}
      {logs.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="rounded-lg border border-(--border) bg-(--card) overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-(--border) text-xs text-(--muted-foreground)">
                <th className="px-4 py-2.5 text-left font-medium">Opportunity</th>
                <th className="px-4 py-2.5 text-left font-medium">Contact</th>
                <th className="px-4 py-2.5 text-left font-medium">Source Stage</th>
                <th className="px-4 py-2.5 text-left font-medium">Pulse Stage</th>
                <th className="px-4 py-2.5 text-left font-medium">Reason</th>
                <th className="px-4 py-2.5 text-left font-medium">Status</th>
                <th className="px-4 py-2.5 text-left font-medium">Value</th>
                <th className="px-4 py-2.5 text-left font-medium">Last Synced</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((row) => (
                <tr key={row.id} className="border-b border-(--border) last:border-0 hover:bg-(--accent)">
                  <td className="px-4 py-2.5 font-medium max-w-48 truncate">
                    {row.source_opp_name ?? row.source_opp_id}
                  </td>
                  <td className="px-4 py-2.5 text-(--muted-foreground) max-w-36 truncate">
                    {row.contact_name ?? '--'}
                  </td>
                  <td className="px-4 py-2.5 text-(--muted-foreground) max-w-36 truncate">
                    {row.source_stage_name ?? '--'}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      STAGE_STYLES[row.pulse_stage_name] ?? 'bg-gray-100 text-gray-700'
                    }`}>
                      {row.pulse_stage_name}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-(--muted-foreground) max-w-64 truncate" title={row.reason ?? ''}>
                    {row.reason ?? '--'}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      STATUS_STYLES[row.status] ?? 'bg-gray-100 text-gray-700'
                    }`}>
                      {row.status.replace('_', ' ')}
                    </span>
                    {row.error && (
                      <span className="block text-[10px] text-red-500 mt-0.5 truncate max-w-36" title={row.error}>
                        {row.error}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-(--muted-foreground)">
                    {row.monetary_value != null ? `$${row.monetary_value.toLocaleString()}` : '--'}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">
                    {formatDateTime(row.last_synced_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-(--muted-foreground)">
            Page {page} of {totalPages} ({total} total)
          </p>
          <div className="flex gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="rounded border border-(--border) p-1.5 hover:bg-(--accent) disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="rounded border border-(--border) p-1.5 hover:bg-(--accent) disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <SyncTimestamp timestamp={logs.length > 0 ? logs[0].last_synced_at : null} />
    </div>
  )
}
