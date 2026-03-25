import { useState, useRef, useEffect } from 'react'
import { Columns3, Check } from 'lucide-react'

export interface ColumnDef {
  key: string
  label: string
  defaultVisible?: boolean
  group?: string
}

interface ColumnSelectorProps {
  columns: ColumnDef[]
  visibleKeys: Set<string>
  onChange: (visibleKeys: Set<string>) => void
}

export function ColumnSelector({ columns, visibleKeys, onChange }: ColumnSelectorProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close on click outside
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const toggle = (key: string) => {
    const next = new Set(visibleKeys)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    onChange(next)
  }

  const showAll = () => onChange(new Set(columns.map((c) => c.key)))
  const resetDefaults = () =>
    onChange(new Set(columns.filter((c) => c.defaultVisible !== false).map((c) => c.key)))

  // Group columns
  const groups = new Map<string, ColumnDef[]>()
  for (const col of columns) {
    const g = col.group ?? 'Columns'
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push(col)
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-md border border-(--border) bg-(--card) px-2.5 py-1.5 text-xs font-medium hover:bg-(--accent)"
      >
        <Columns3 className="h-3.5 w-3.5" />
        Columns
        <span className="text-(--muted-foreground)">({visibleKeys.size})</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-64 rounded-lg border border-(--border) bg-(--card) shadow-lg">
          <div className="flex items-center justify-between border-b border-(--border) px-3 py-2">
            <span className="text-xs font-medium">Toggle Columns</span>
            <div className="flex gap-2">
              <button onClick={resetDefaults} className="text-[11px] text-(--muted-foreground) hover:text-(--foreground)">
                Reset
              </button>
              <button onClick={showAll} className="text-[11px] text-(--muted-foreground) hover:text-(--foreground)">
                All
              </button>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto p-1">
            {[...groups.entries()].map(([groupName, groupCols]) => (
              <div key={groupName}>
                {groups.size > 1 && (
                  <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-(--muted-foreground)">
                    {groupName}
                  </div>
                )}
                {groupCols.map((col) => {
                  const active = visibleKeys.has(col.key)
                  return (
                    <button
                      key={col.key}
                      onClick={() => toggle(col.key)}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-(--accent)"
                    >
                      <div
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          active
                            ? 'border-blue-500 bg-blue-500 text-white'
                            : 'border-(--border)'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </div>
                      <span className={active ? 'text-(--foreground)' : 'text-(--muted-foreground)'}>{col.label}</span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Hook to manage visible column state with localStorage persistence */
export function useColumnVisibility(storageKey: string, columns: ColumnDef[]): [Set<string>, (s: Set<string>) => void] {
  const [visible, setVisible] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored) return new Set(JSON.parse(stored))
    } catch { /* ignore */ }
    return new Set(columns.filter((c) => c.defaultVisible !== false).map((c) => c.key))
  })

  const update = (next: Set<string>) => {
    setVisible(next)
    localStorage.setItem(storageKey, JSON.stringify([...next]))
  }

  return [visible, update]
}
