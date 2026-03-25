import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  LayoutDashboard,
  Database,
  ScrollText,
  GitBranch,
  Layers,
  Target,
  Users,
  Contact,
  MessageSquare,
  Zap,
  ChevronDown,
  ChevronRight
} from 'lucide-react'
import { useRecordStats, type RecordStats } from '@/hooks/useRecordStats'

interface NavItem {
  label: string
  path: string
  icon: React.ReactNode
  countKey?: keyof RecordStats
}

const linkBase =
  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors'
const linkInactive = 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
const linkActive = 'bg-zinc-800 text-zinc-100'

function CountBadge({ count }: { count: number | undefined }) {
  if (count === undefined || count === 0) return null
  return (
    <span className="ml-auto rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium leading-none text-zinc-400 tabular-nums">
      {count > 999 ? `${(count / 1000).toFixed(1)}k` : count}
    </span>
  )
}

export function Sidebar() {
  const location = useLocation()
  const isRecordsActive = location.pathname.startsWith('/records')
  const [recordsOpen, setRecordsOpen] = useState(isRecordsActive)
  const stats = useRecordStats()

  const recordsSubItems: NavItem[] = [
    { label: 'Pipelines', path: '/records/pipelines', icon: <GitBranch className="h-4 w-4" />, countKey: 'pipelines' },
    { label: 'Stages', path: '/records/stages', icon: <Layers className="h-4 w-4" />, countKey: 'stages' },
    { label: 'Opportunities', path: '/records/opportunities', icon: <Target className="h-4 w-4" />, countKey: 'opportunities' },
    { label: 'Users', path: '/records/users', icon: <Users className="h-4 w-4" />, countKey: 'users' },
    { label: 'Contacts', path: '/records/contacts', icon: <Contact className="h-4 w-4" />, countKey: 'contacts' },
    { label: 'Messages', path: '/records/messages', icon: <MessageSquare className="h-4 w-4" />, countKey: 'messages' }
  ]

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col bg-zinc-900 text-zinc-100">
      {/* Branding */}
      <div className="flex items-center gap-3 border-b border-zinc-800 px-5 py-4">
        <Activity className="h-6 w-6 text-indigo-400" />
        <div>
          <h1 className="text-sm font-semibold leading-tight">RI Sales Pulse</h1>
          <p className="text-[11px] text-zinc-500">Admin Dashboard</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {/* Dashboard */}
        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            `${linkBase} ${isActive ? linkActive : linkInactive}`
          }
        >
          <LayoutDashboard className="h-4 w-4" />
          Dashboard
        </NavLink>

        {/* Records (expandable) */}
        <button
          onClick={() => setRecordsOpen((o) => !o)}
          className={`${linkBase} w-full ${isRecordsActive ? 'text-zinc-100' : linkInactive}`}
        >
          <Database className="h-4 w-4" />
          <span className="flex-1 text-left">Records</span>
          {recordsOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
          )}
        </button>

        {recordsOpen && (
          <div className="ml-3 space-y-0.5 border-l border-zinc-800 pl-3">
            {recordsSubItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `${linkBase} ${isActive ? linkActive : linkInactive}`
                }
              >
                {item.icon}
                <span className="flex-1">{item.label}</span>
                {item.countKey && <CountBadge count={stats?.[item.countKey]} />}
              </NavLink>
            ))}
          </div>
        )}

        {/* Pulse Log */}
        <NavLink
          to="/records/pulse-log"
          className={({ isActive }) =>
            `${linkBase} ${isActive ? linkActive : linkInactive}`
          }
        >
          <Zap className="h-4 w-4" />
          Pulse Log
        </NavLink>

        {/* Logs */}
        <NavLink
          to="/logs"
          className={({ isActive }) =>
            `${linkBase} ${isActive ? linkActive : linkInactive}`
          }
        >
          <ScrollText className="h-4 w-4" />
          Logs
        </NavLink>
      </nav>

      {/* Footer */}
      <div className="border-t border-zinc-800 px-5 py-3">
        <p className="text-[11px] text-zinc-600">v0.1.0</p>
      </div>
    </aside>
  )
}
