import { Database } from 'lucide-react'
import type { DashboardData } from '@/hooks/useDashboard'

interface CountRow {
  label: string
  value: number | string
}

export function RecordCounts({ data }: { data: DashboardData | null }) {
  const counts = data?.counts

  const rows: CountRow[] = [
    { label: 'Opportunities', value: counts?.opportunities ?? 0 },
    { label: 'Contacts', value: counts?.contacts ?? 0 },
    { label: 'Messages', value: counts?.messages ?? 0 },
    { label: 'Users', value: counts?.users ?? 0 },
    {
      label: 'Pipeline Value',
      value: `$${(counts?.totalPipelineValue ?? 0).toLocaleString()}`
    }
  ]

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-medium text-[var(--muted-foreground)]">Records</h2>
        <Database className="h-4 w-4 text-[var(--muted-foreground)]" />
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between items-center">
            <span className="text-sm text-[var(--muted-foreground)]">{row.label}</span>
            <span className="text-sm font-semibold">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
