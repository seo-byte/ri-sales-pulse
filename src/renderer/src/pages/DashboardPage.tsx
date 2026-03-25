import { useDashboard } from '@/hooks/useDashboard'
import { EngineStatus } from '@/components/dashboard/EngineStatus'
import { LastSyncInfo } from '@/components/dashboard/LastSyncInfo'
import { RecordCounts } from '@/components/dashboard/RecordCounts'
import { ConnectionTest } from '@/components/dashboard/ConnectionTest'
import { SyncTrigger } from '@/components/dashboard/SyncTrigger'
import { PulseSync } from '@/components/dashboard/PulseSync'
import { Loader2 } from 'lucide-react'

export function DashboardPage() {
  const { data, loading, error, refresh } = useDashboard()

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--muted-foreground)]" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Dashboard</h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            Engine status and sync overview
          </p>
        </div>
        <SyncTrigger data={data} onComplete={refresh} />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <EngineStatus data={data} />
        <LastSyncInfo data={data} />
        <RecordCounts data={data} />
        <ConnectionTest />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <PulseSync />
      </div>
    </div>
  )
}
