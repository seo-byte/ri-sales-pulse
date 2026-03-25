import { Inbox } from 'lucide-react'

export function EmptyState({ message }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-(--border) bg-(--card) py-16 text-(--muted-foreground)">
      <Inbox className="h-10 w-10 mb-3 opacity-40" />
      <p className="text-sm">{message ?? 'No data synced yet.'}</p>
      <p className="text-xs mt-1 opacity-60">Run a sync from the Dashboard to populate records.</p>
    </div>
  )
}
