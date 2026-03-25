import { useState, useEffect, useCallback } from 'react'
import { GitBranch, ChevronDown, ChevronRight, Loader2, RefreshCw, Copy, Check } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { EmptyState } from '@/components/shared/EmptyState'
import { SyncTimestamp } from '@/components/shared/SyncTimestamp'

function CopyId({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation()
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
  synced_at: string
}

interface Pipeline {
  id: string
  name: string
  stage_count: number
  synced_at: string
  stages: Stage[]
}

export function PipelinesPage() {
  const [pipelines, setPipelines] = useState<Pipeline[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const fetchPipelines = useCallback(() => {
    apiFetch<{ pipelines: Pipeline[] }>('/records/pipelines')
      .then((data) => setPipelines(data.pipelines))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { fetchPipelines() }, [fetchPipelines])

  const handleSyncPipelines = async () => {
    setSyncing(true)
    try {
      await apiFetch('/sync/trigger?target=pipelines', { method: 'POST' })
      fetchPipelines()
    } catch { /* ignore */ }
    finally { setSyncing(false) }
  }

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-(--muted-foreground)" />
      </div>
    )
  }

  const latestSync = pipelines.length > 0 ? pipelines[0].synced_at : null

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <GitBranch className="h-5 w-5 text-(--muted-foreground)" />
          <div>
            <h2 className="text-xl font-semibold">Pipelines</h2>
            <p className="text-sm text-(--muted-foreground)">
              {pipelines.length} pipeline{pipelines.length !== 1 ? 's' : ''} synced from GHL
            </p>
          </div>
        </div>
        <button
          onClick={handleSyncPipelines}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-md border border-(--border) bg-(--card) px-3 py-1.5 text-sm font-medium hover:bg-(--accent) disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing...' : 'Sync Pipelines'}
        </button>
      </div>

      {pipelines.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-3">
          {pipelines.map((pipeline) => {
            const isOpen = expanded.has(pipeline.id)
            return (
              <div key={pipeline.id} className="rounded-lg border border-(--border) bg-(--card)">
                <button
                  onClick={() => toggle(pipeline.id)}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-(--accent) rounded-lg"
                >
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 text-(--muted-foreground)" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-(--muted-foreground)" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-medium">{pipeline.name}</p>
                    <p className="text-xs text-(--muted-foreground) mt-0.5">
                      {pipeline.stage_count} stage{pipeline.stage_count !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <CopyId value={pipeline.id} />
                </button>

                {isOpen && pipeline.stages.length > 0 && (
                  <div className="border-t border-(--border) px-5 py-3">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-(--muted-foreground)">
                          <th className="text-left font-medium pb-2 w-12">#</th>
                          <th className="text-left font-medium pb-2">Stage Name</th>
                          <th className="text-left font-medium pb-2">Stage ID</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pipeline.stages.map((stage) => (
                          <tr key={stage.id} className="border-t border-(--border)">
                            <td className="py-2 text-(--muted-foreground)">{stage.position}</td>
                            <td className="py-2">{stage.name}</td>
                            <td className="py-2">
                              <CopyId value={stage.id} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <SyncTimestamp timestamp={latestSync} />
    </div>
  )
}
