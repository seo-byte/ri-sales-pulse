import { useState, useEffect } from 'react'
import { Layers, Loader2, Copy, Check } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { formatDateTime } from '@/lib/date'
import { EmptyState } from '@/components/shared/EmptyState'
import { SyncTimestamp } from '@/components/shared/SyncTimestamp'

function CopyId({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 group cursor-pointer rounded px-1.5 py-0.5 hover:bg-(--accent) transition-colors"
      title="Click to copy"
    >
      <code className="text-xs text-(--muted-foreground) font-mono">{value}</code>
      {copied
        ? <Check className="h-3 w-3 text-green-500 shrink-0" />
        : <Copy className="h-3 w-3 text-(--muted-foreground) opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
      }
    </button>
  )
}

interface Stage {
  id: string
  name: string
  position: number
  pipeline_id: string
  pipeline_name: string
  synced_at: string
}

export function StagesPage() {
  const [stages, setStages] = useState<Stage[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<{ stages: Stage[] }>('/records/stages')
      .then((data) => setStages(data.stages))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-(--muted-foreground)" />
      </div>
    )
  }

  // Group by pipeline
  const grouped = stages.reduce<Record<string, Stage[]>>((acc, stage) => {
    const key = stage.pipeline_name
    if (!acc[key]) acc[key] = []
    acc[key].push(stage)
    return acc
  }, {})

  const latestSync = stages.length > 0 ? stages[0].synced_at : null

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Layers className="h-5 w-5 text-(--muted-foreground)" />
        <div>
          <h2 className="text-xl font-semibold">Pipeline Stages</h2>
          <p className="text-sm text-(--muted-foreground)">
            {stages.length} stage{stages.length !== 1 ? 's' : ''} across {Object.keys(grouped).length} pipeline{Object.keys(grouped).length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {stages.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([pipelineName, pipelineStages]) => (
            <div key={pipelineName}>
              <h3 className="text-sm font-semibold mb-2 text-(--foreground)">{pipelineName}</h3>
              <div className="rounded-lg border border-(--border) bg-(--card) overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-(--border) bg-(--muted)">
                      <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2 w-20">Position</th>
                      <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Stage Name</th>
                      <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Stage ID</th>
                      <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Synced At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineStages.map((stage) => (
                      <tr key={stage.id} className="border-b border-(--border) last:border-0">
                        <td className="px-4 py-2.5 text-(--muted-foreground)">{stage.position}</td>
                        <td className="px-4 py-2.5 font-medium">{stage.name}</td>
                        <td className="px-4 py-2.5">
                          <CopyId value={stage.id} />
                        </td>
                        <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">
                          {formatDateTime(stage.synced_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      <SyncTimestamp timestamp={latestSync} />
    </div>
  )
}
