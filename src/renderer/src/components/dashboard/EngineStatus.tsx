import { useEffect, useState } from 'react'
import { Power, Loader2 } from 'lucide-react'
import type { DashboardData } from '@/hooks/useDashboard'

function formatTimeUntil(isoDate: string): string {
  const diff = new Date(isoDate).getTime() - Date.now()
  if (diff <= 0) return 'now'
  const mins = Math.floor(diff / 60000)
  const secs = Math.floor((diff % 60000) / 1000)
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

const INTERVAL_OPTIONS = [
  { label: '15 min', ms: 900000 },
  { label: '1 hour', ms: 3600000 },
  { label: '4 hours', ms: 14400000 },
  { label: '1 day', ms: 86400000 },
  { label: '1 week', ms: 604800000 },
  { label: '1 month', ms: 2592000000 },
]

function formatInterval(ms: number): string {
  const match = INTERVAL_OPTIONS.find((o) => o.ms === ms)
  if (match) return match.label
  if (ms < 3600000) return `${Math.round(ms / 60000)} min`
  if (ms < 86400000) return `${Math.round(ms / 3600000)} hours`
  return `${Math.round(ms / 86400000)} days`
}

export function EngineStatus({ data }: { data: DashboardData | null }) {
  const [, setTick] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(interval)
  }, [])

  const status = data?.engineStatus
  const running = status?.running ?? false
  const syncing = status?.syncing ?? false
  const progress = status?.progress ?? null

  return (
    <div className="rounded-lg border border-(--border) bg-(--card) p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-medium text-(--muted-foreground)">Engine Status</h2>
        <Power className={`h-4 w-4 ${running ? 'text-green-500' : 'text-(--muted-foreground)'}`} />
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          {syncing ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
          ) : (
            <div className={`h-2.5 w-2.5 rounded-full ${running ? 'bg-green-500' : 'bg-(--muted-foreground)'}`} />
          )}
          <span className="text-sm font-medium">
            {syncing ? 'Syncing...' : running ? 'Running' : 'Stopped'}
          </span>
        </div>

        {/* Progress bar */}
        {syncing && progress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-(--muted-foreground)">{progress.label}</span>
              <span className="font-medium tabular-nums">{progress.percent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-(--muted)">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-500"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <p className="text-[11px] text-(--muted-foreground)">
              Step {progress.step}/{progress.totalSteps}
            </p>
          </div>
        )}

        {status?.nextSyncAt && !syncing && (
          <div className="text-xs text-(--muted-foreground)">
            Next sync: {formatTimeUntil(status.nextSyncAt)}
          </div>
        )}
        <div className="text-xs text-(--muted-foreground)">
          Interval: {formatInterval(status?.syncIntervalMs ?? 900000)}
        </div>
      </div>
    </div>
  )
}
