import { useState, useRef, useEffect } from 'react'
import {
  RefreshCw, Loader2, ChevronDown, Play, Square, Clock,
  Contact, Target, MessageSquare, Layers
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { DashboardData } from '@/hooks/useDashboard'

type SyncTarget = 'all' | 'contacts' | 'opportunities' | 'messages'

const SYNC_TARGETS: { value: SyncTarget; label: string; icon: React.ReactNode }[] = [
  { value: 'all', label: 'Full Sync', icon: <Layers className="h-3.5 w-3.5" /> },
  { value: 'contacts', label: 'Contacts Only', icon: <Contact className="h-3.5 w-3.5" /> },
  { value: 'opportunities', label: 'Opportunities Only', icon: <Target className="h-3.5 w-3.5" /> },
  { value: 'messages', label: 'Messages Only', icon: <MessageSquare className="h-3.5 w-3.5" /> },
]

const INTERVAL_OPTIONS = [
  { label: '15 min', ms: 900000 },
  { label: '1 hour', ms: 3600000 },
  { label: '4 hours', ms: 14400000 },
  { label: '1 day', ms: 86400000 },
  { label: '1 week', ms: 604800000 },
  { label: '1 month', ms: 2592000000 },
]

interface SyncTriggerProps {
  data: DashboardData | null
  onComplete?: () => void
}

export function SyncTrigger({ data, onComplete }: SyncTriggerProps) {
  const [syncing, setSyncing] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const engineStatus = data?.engineStatus
  const isRunning = engineStatus?.running ?? false
  const isSyncing = engineStatus?.syncing ?? false

  useEffect(() => {
    if (!dropdownOpen) return
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setDropdownOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [dropdownOpen])

  const triggerSync = async (target: SyncTarget) => {
    setDropdownOpen(false)
    setSyncing(true)
    try {
      await apiFetch(`/sync/trigger?target=${target}`, { method: 'POST' })
      onComplete?.()
    } catch { /* dashboard shows error */ } finally {
      setSyncing(false)
    }
  }

  const toggleEngine = async () => {
    try {
      if (isRunning) {
        await apiFetch('/sync/stop', { method: 'POST' })
      } else {
        await apiFetch('/sync/start', { method: 'POST' })
      }
      onComplete?.()
    } catch { /* ignore */ }
  }

  const changeInterval = async (ms: number) => {
    try {
      await apiFetch('/sync/interval', {
        method: 'POST',
        body: JSON.stringify({ ms })
      })
      onComplete?.()
    } catch { /* ignore */ }
  }

  const busy = syncing || isSyncing

  const selectClass = 'rounded-md border border-(--border) bg-(--card) px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-(--ring)'

  return (
    <div className="flex items-center gap-2">
      {/* Interval selector */}
      <div className="flex items-center gap-1.5">
        <Clock className="h-3.5 w-3.5 text-(--muted-foreground)" />
        <select
          value={engineStatus?.syncIntervalMs ?? 900000}
          onChange={(e) => changeInterval(parseInt(e.target.value, 10))}
          className={selectClass}
        >
          {INTERVAL_OPTIONS.map((opt) => (
            <option key={opt.ms} value={opt.ms}>{opt.label}</option>
          ))}
        </select>
      </div>

      {/* Start/Stop button */}
      <button
        onClick={toggleEngine}
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
          isRunning
            ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
            : 'border-green-200 bg-green-50 text-green-700 hover:bg-green-100'
        }`}
      >
        {isRunning ? (
          <><Square className="h-3 w-3" /> Stop</>
        ) : (
          <><Play className="h-3 w-3" /> Start</>
        )}
      </button>

      {/* Sync trigger with dropdown */}
      <div ref={dropdownRef} className="relative">
        <div className="flex">
          <button
            onClick={() => triggerSync('all')}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-l-md border border-(--border) bg-(--card) px-3 py-1.5 text-xs font-medium hover:bg-(--accent) disabled:opacity-50"
          >
            {busy ? (
              <><Loader2 className="h-3 w-3 animate-spin" /> Syncing...</>
            ) : (
              <><RefreshCw className="h-3 w-3" /> Sync Now</>
            )}
          </button>
          <button
            onClick={() => setDropdownOpen((o) => !o)}
            disabled={busy}
            className="inline-flex items-center rounded-r-md border border-l-0 border-(--border) bg-(--card) px-1.5 py-1.5 hover:bg-(--accent) disabled:opacity-50"
          >
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>

        {dropdownOpen && (
          <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-(--border) bg-(--card) shadow-lg py-1">
            {SYNC_TARGETS.map((t) => (
              <button
                key={t.value}
                onClick={() => triggerSync(t.value)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-xs hover:bg-(--accent)"
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
