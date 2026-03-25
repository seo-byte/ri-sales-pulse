import { useState, useRef, useEffect, useCallback } from 'react'
import { ScrollText, Trash2, X, Download } from 'lucide-react'
import { useLogs, type LogLevel, type LogSource, type LogEntry } from '@/hooks/useLogs'

const LEVEL_OPTIONS: ('ALL' | LogLevel)[] = ['ALL', 'INFO', 'WARN', 'ERROR']

const SOURCE_OPTIONS: ('ALL' | LogSource)[] = [
  'ALL',
  'sync-engine',
  'sync-pipelines',
  'sync-users',
  'sync-contacts',
  'sync-opportunities',
  'sync-conversations',
  'api',
  'write-back',
  'server',
  'database',
  'ghl-client'
]

const LEVEL_COLORS: Record<LogLevel, string> = {
  INFO: 'text-cyan-400',
  WARN: 'text-yellow-400',
  ERROR: 'text-red-400'
}

const SOURCE_COLORS: Record<string, string> = {
  'sync-engine': 'text-purple-400',
  'sync-pipelines': 'text-purple-300',
  'sync-users': 'text-purple-300',
  'sync-contacts': 'text-purple-300',
  'sync-opportunities': 'text-purple-300',
  'sync-conversations': 'text-purple-300',
  api: 'text-blue-400',
  'write-back': 'text-emerald-400',
  server: 'text-zinc-400',
  database: 'text-orange-400',
  'ghl-client': 'text-sky-400'
}

import { formatLogTimestamp } from '@/lib/date'

function LogLine({ entry }: { entry: LogEntry }) {
  return (
    <div className="flex gap-2 leading-5 hover:bg-zinc-800/50">
      <span className="shrink-0 text-zinc-600">{formatLogTimestamp(entry.timestamp)}</span>
      <span className={`shrink-0 w-12 font-semibold ${LEVEL_COLORS[entry.level]}`}>
        {entry.level}
      </span>
      <span className={`shrink-0 ${SOURCE_COLORS[entry.source] ?? 'text-zinc-400'}`}>
        [{entry.source}]
      </span>
      <span className="text-zinc-300">{entry.message}</span>
    </div>
  )
}

export function LogsPage() {
  const { entries, totalOnServer, clearLocal } = useLogs()
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogLevel>('ALL')
  const [sourceFilter, setSourceFilter] = useState<'ALL' | LogSource>('ALL')

  // Auto-scroll tracking
  const scrollRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef(true)

  const filtered = entries.filter((e) => {
    if (levelFilter !== 'ALL' && e.level !== levelFilter) return false
    if (sourceFilter !== 'ALL' && e.source !== sourceFilter) return false
    return true
  })

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    // User is "at bottom" if within 40px of the end
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    autoScrollRef.current = atBottom
  }, [])

  // Auto-scroll on new entries
  useEffect(() => {
    const el = scrollRef.current
    if (el && autoScrollRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [filtered.length])

  const hasFilters = levelFilter !== 'ALL' || sourceFilter !== 'ALL'

  const clearFilters = () => {
    setLevelFilter('ALL')
    setSourceFilter('ALL')
  }

  const selectClass =
    'rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 outline-none focus:border-zinc-500'

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ScrollText className="h-5 w-5 text-(--muted-foreground)" />
          <div>
            <h2 className="text-xl font-semibold">Logs</h2>
            <p className="text-sm text-(--muted-foreground)">Real-time engine activity logs</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const text = filtered
                .map((e) => `${e.timestamp}\t${e.level}\t[${e.source}]\t${e.message}`)
                .join('\n')
              const blob = new Blob([text], { type: 'text/plain' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `ri-pulse-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.txt`
              a.click()
              URL.revokeObjectURL(url)
            }}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-(--border) bg-(--card) px-3 py-1.5 text-xs font-medium hover:bg-(--accent) disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            Export
          </button>
          <button
            onClick={clearLocal}
            className="inline-flex items-center gap-1.5 rounded-md border border-(--border) bg-(--card) px-3 py-1.5 text-xs font-medium hover:bg-(--accent)"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5">
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          Level
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as typeof levelFilter)}
            className={selectClass}
          >
            {LEVEL_OPTIONS.map((l) => (
              <option key={l} value={l}>
                {l === 'ALL' ? 'All levels' : l}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-zinc-400">
          Source
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            className={selectClass}
          >
            {SOURCE_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s === 'ALL' ? 'All sources' : s}
              </option>
            ))}
          </select>
        </label>

        {hasFilters && (
          <button
            onClick={clearFilters}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-3 w-3" />
            Clear filters
          </button>
        )}

        <div className="ml-auto text-xs text-zinc-600">
          {filtered.length === entries.length
            ? `${entries.length} entries`
            : `${filtered.length} / ${entries.length} entries`}
          {totalOnServer > 0 && ` (${totalOnServer} total on server)`}
        </div>
      </div>

      {/* Log viewer */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs"
      >
        {filtered.length === 0 ? (
          <div className="flex h-full items-center justify-center text-zinc-600">
            {entries.length === 0
              ? 'Waiting for log entries...'
              : 'No entries match the current filters.'}
          </div>
        ) : (
          <div className="space-y-px">
            {filtered.map((entry) => (
              <LogLine key={entry.id} entry={entry} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
