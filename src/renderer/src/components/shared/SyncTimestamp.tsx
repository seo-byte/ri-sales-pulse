import { Clock } from 'lucide-react'
import { formatDateTime } from '@/lib/date'

export function SyncTimestamp({ timestamp }: { timestamp: string | null }) {
  if (!timestamp) return null

  return (
    <div className="flex items-center gap-1.5 text-xs text-(--muted-foreground) mt-4 pt-3 border-t border-(--border)">
      <Clock className="h-3 w-3" />
      Last synced: {formatDateTime(timestamp)}
    </div>
  )
}
