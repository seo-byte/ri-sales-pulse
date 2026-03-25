import { CheckCircle2, XCircle, Clock } from 'lucide-react'
import type { DashboardData } from '@/hooks/useDashboard'
import { formatRelative } from '@/lib/date'

export function LastSyncInfo({ data }: { data: DashboardData | null }) {
  const lastSync = data?.engineStatus?.lastSync

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-medium text-[var(--muted-foreground)]">Last Sync</h2>
        <Clock className="h-4 w-4 text-[var(--muted-foreground)]" />
      </div>

      {!lastSync ? (
        <p className="text-sm text-[var(--muted-foreground)]">No sync completed yet</p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {lastSync.success ? (
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            ) : (
              <XCircle className="h-4 w-4 text-red-500" />
            )}
            <span className="text-sm font-medium">
              {lastSync.success ? 'Success' : 'Failed'}
            </span>
            <span className="text-xs text-[var(--muted-foreground)]">
              {formatRelative(lastSync.completedAt)}
            </span>
          </div>

          <div className="text-xs text-[var(--muted-foreground)]">
            Duration: {(lastSync.durationMs / 1000).toFixed(1)}s
          </div>

          {lastSync.error && (
            <p className="text-xs text-red-500 bg-red-50 rounded p-2">{lastSync.error}</p>
          )}

          {lastSync.success && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[var(--muted-foreground)]">Opportunities:</span>{' '}
                <span className="font-medium">{lastSync.opportunities?.synced ?? 0}</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Contacts:</span>{' '}
                <span className="font-medium">{lastSync.contacts?.synced ?? 0}</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Messages:</span>{' '}
                <span className="font-medium">{lastSync.conversations?.messagesSynced ?? 0}</span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">Users:</span>{' '}
                <span className="font-medium">{lastSync.users?.synced ?? 0}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
