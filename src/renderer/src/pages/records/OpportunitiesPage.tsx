import React, { useState, useEffect, useCallback, type ReactNode } from 'react'
import { Target, Loader2, Search } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { formatDate, formatDateTime } from '@/lib/date'
import { EmptyState } from '@/components/shared/EmptyState'
import { SyncTimestamp } from '@/components/shared/SyncTimestamp'
import { Pagination } from '@/components/shared/Pagination'
import { SortableHeader } from '@/components/shared/SortableHeader'
import { TemperatureBadge } from '@/components/shared/TemperatureBadge'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { ColumnSelector, useColumnVisibility, type ColumnDef } from '@/components/shared/ColumnSelector'
import { ImportButton } from '@/components/shared/ImportDialog'

interface Opportunity {
  id: string
  name: string
  pipeline_id: string
  stage_id: string
  stage_name: string
  status: string
  contact_id: string | null
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
  contact_temperature: string | null
  assigned_to: string | null
  assigned_to_name: string | null
  assigned_name: string | null
  monetary_value: number | null
  priority_score: number | null
  source: string | null
  lost_reason_id: string | null
  lost_reason_name: string | null
  followers: string | null
  notes: string | null
  tags: string | null
  engagement_score: number | null
  company_name: string | null
  website: string | null
  recurring_deal: string | null
  city: string | null
  address: string | null
  closing_percent: number | null
  reason: string | null
  contact_owner: string | null
  next_follow_up_date: string | null
  reason_won: string | null
  custom_fields: string | null
  created_at: string
  updated_at: string
  synced_at: string
  written_back_at: string | null
}

interface OppResponse {
  opportunities: Opportunity[]
  total: number
  page: number
  limit: number
  totalPages: number
}

interface Filters {
  search: string
  stage: string
  status: string
  assigned_to: string
}

interface FilterOptions {
  stages: string[]
  users: { id: string; name: string }[]
}

const OPP_COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Name', group: 'Core' },
  { key: 'contact', label: 'Contact', group: 'Core' },
  { key: 'contact_phone', label: 'Phone', group: 'Contact', defaultVisible: false },
  { key: 'contact_email', label: 'Email', group: 'Contact', defaultVisible: false },
  { key: 'stage', label: 'Stage', group: 'Core' },
  { key: 'status', label: 'Status', group: 'Core' },
  { key: 'assigned_to', label: 'Assigned To', group: 'Core' },
  { key: 'assigned_name', label: 'Assigned Name', group: 'Core', defaultVisible: false },
  { key: 'value', label: 'Value', group: 'Core' },
  { key: 'source', label: 'Source', group: 'Details', defaultVisible: false },
  { key: 'tags', label: 'Tags', group: 'Details', defaultVisible: false },
  { key: 'notes', label: 'Notes', group: 'Details', defaultVisible: false },
  { key: 'followers', label: 'Followers', group: 'Details', defaultVisible: false },
  { key: 'engagement_score', label: 'Engagement Score', group: 'Details', defaultVisible: false },
  { key: 'company_name', label: 'Company (SEO)', group: 'Details', defaultVisible: false },
  { key: 'website', label: 'Website', group: 'Details', defaultVisible: false },
  { key: 'recurring_deal', label: 'Recurring Deal', group: 'Details', defaultVisible: false },
  { key: 'city', label: 'City', group: 'Details', defaultVisible: false },
  { key: 'address', label: 'Address', group: 'Details', defaultVisible: false },
  { key: 'closing_percent', label: '% Closing', group: 'Sales', defaultVisible: false },
  { key: 'reason', label: 'Reason', group: 'Sales', defaultVisible: false },
  { key: 'reason_won', label: 'Reason Won', group: 'Sales', defaultVisible: false },
  { key: 'lost_reason_name', label: 'Lost Reason', group: 'Sales', defaultVisible: false },
  { key: 'contact_owner', label: 'Contact Owner', group: 'Sales', defaultVisible: false },
  { key: 'next_follow_up_date', label: 'Next Follow Up', group: 'Sales', defaultVisible: false },
  { key: 'priority_score', label: 'Priority Score', group: 'Pulse', defaultVisible: false },
  { key: 'pipeline_id', label: 'Pipeline ID', group: 'System', defaultVisible: false },
  { key: 'stage_id', label: 'Stage ID', group: 'System', defaultVisible: false },
  { key: 'created_at', label: 'Created', group: 'System' },
  { key: 'updated_at', label: 'Updated', group: 'System', defaultVisible: false },
  { key: 'synced_at', label: 'Synced', group: 'System', defaultVisible: false },
  { key: 'written_back_at', label: 'Written Back', group: 'System', defaultVisible: false },
]

function CellValue({ children }: { children: ReactNode }) {
  return <td className="px-4 py-2.5 text-(--muted-foreground)">{children}</td>
}

export function OpportunitiesPage() {
  const [data, setData] = useState<OppResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('name')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [filters, setFilters] = useState<Filters>({ search: '', stage: '', status: '', assigned_to: '' })
  const [searchInput, setSearchInput] = useState('')
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({ stages: [], users: [] })
  const [visibleCols, setVisibleCols] = useColumnVisibility('opp-columns', OPP_COLUMNS)

  useEffect(() => {
    Promise.all([
      apiFetch<{ stages: { name: string }[] }>('/records/stages'),
      apiFetch<{ users: { id: string; name: string }[] }>('/records/users')
    ]).then(([stagesData, usersData]) => {
      const uniqueStages = [...new Set(stagesData.stages.map((s) => s.name))]
      setFilterOptions({ stages: uniqueStages, users: usersData.users })
    }).catch(() => {})
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page), limit: '50', sort, order,
        ...(filters.search && { search: filters.search }),
        ...(filters.stage && { stage: filters.stage }),
        ...(filters.status && { status: filters.status }),
        ...(filters.assigned_to && { assigned_to: filters.assigned_to })
      })
      setData(await apiFetch<OppResponse>(`/records/opportunities?${params}`))
    } catch { /* keep existing */ } finally { setLoading(false) }
  }, [page, sort, order, filters])

  useEffect(() => { fetchData() }, [fetchData])

  const handleSort = (field: string) => {
    if (sort === field) setOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else { setSort(field); setOrder('asc') }
    setPage(1)
  }

  const handleSearch = () => { setFilters((f) => ({ ...f, search: searchInput })); setPage(1) }
  const handleFilterChange = (key: keyof Filters, value: string) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1) }
  const hasFilters = filters.search || filters.stage || filters.status || filters.assigned_to

  const show = (key: string) => visibleCols.has(key)
  const visibleCount = OPP_COLUMNS.filter((c) => show(c.key)).length

  const selectClass = 'rounded-md border border-(--border) bg-(--card) px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-(--ring)'
  const latestSync = data?.opportunities?.[0]?.synced_at ?? null

  const renderCell = (opp: Opportunity, key: string): ReactNode => {
    switch (key) {
      case 'name': return <td className="px-4 py-2.5 font-medium max-w-50 truncate">{opp.name}</td>
      case 'contact': return (
        <td className="px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="truncate max-w-35">{opp.contact_name ?? '--'}</span>
            {opp.contact_temperature && <TemperatureBadge temperature={opp.contact_temperature} />}
          </div>
        </td>
      )
      case 'contact_phone': return <CellValue>{opp.contact_phone ?? '--'}</CellValue>
      case 'contact_email': return <td className="px-4 py-2.5 text-(--muted-foreground) max-w-44 truncate">{opp.contact_email ?? '--'}</td>
      case 'stage': return <CellValue>{opp.stage_name || '--'}</CellValue>
      case 'status': return <td className="px-4 py-2.5"><StatusBadge status={opp.status} /></td>
      case 'assigned_to': return <CellValue>{opp.assigned_to_name ?? opp.assigned_name ?? '--'}</CellValue>
      case 'assigned_name': return <CellValue>{opp.assigned_name ?? '--'}</CellValue>
      case 'value': return <td className="px-4 py-2.5 text-right tabular-nums">{opp.monetary_value != null ? `$${opp.monetary_value.toLocaleString()}` : '--'}</td>
      case 'source': return <CellValue>{opp.source ?? '--'}</CellValue>
      case 'tags': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground) max-w-44 truncate">{opp.tags ?? '--'}</td>
      case 'notes': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground) max-w-50 truncate">{opp.notes ?? '--'}</td>
      case 'followers': return <CellValue>{opp.followers ?? '--'}</CellValue>
      case 'engagement_score': return <CellValue>{opp.engagement_score ?? '--'}</CellValue>
      case 'company_name': return <CellValue>{opp.company_name ?? '--'}</CellValue>
      case 'website': return <td className="px-4 py-2.5 text-(--muted-foreground) max-w-44 truncate">{opp.website ?? '--'}</td>
      case 'recurring_deal': return <CellValue>{opp.recurring_deal ?? '--'}</CellValue>
      case 'city': return <CellValue>{opp.city ?? '--'}</CellValue>
      case 'address': return <CellValue>{opp.address ?? '--'}</CellValue>
      case 'closing_percent': return <CellValue>{opp.closing_percent != null ? `${opp.closing_percent}%` : '--'}</CellValue>
      case 'reason': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground) max-w-44 truncate">{opp.reason ?? '--'}</td>
      case 'reason_won': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground) max-w-44 truncate">{opp.reason_won ?? '--'}</td>
      case 'lost_reason_name': return <CellValue>{opp.lost_reason_name ?? '--'}</CellValue>
      case 'contact_owner': return <CellValue>{opp.contact_owner ?? '--'}</CellValue>
      case 'next_follow_up_date': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{opp.next_follow_up_date ?? '--'}</td>
      case 'priority_score': return <CellValue>{opp.priority_score ?? '--'}</CellValue>
      case 'pipeline_id': return <td className="px-4 py-2.5"><code className="text-xs text-(--muted-foreground) font-mono">{opp.pipeline_id}</code></td>
      case 'stage_id': return <td className="px-4 py-2.5"><code className="text-xs text-(--muted-foreground) font-mono">{opp.stage_id}</code></td>
      case 'created_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDate(opp.created_at)}</td>
      case 'updated_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDateTime(opp.updated_at)}</td>
      case 'synced_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDateTime(opp.synced_at)}</td>
      case 'written_back_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDateTime(opp.written_back_at)}</td>
      default: return <CellValue>--</CellValue>
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Target className="h-5 w-5 text-(--muted-foreground)" />
        <div className="flex-1">
          <h2 className="text-xl font-semibold">Opportunities</h2>
          <p className="text-sm text-(--muted-foreground)">{data ? `${data.total.toLocaleString()} total` : 'Loading...'}</p>
        </div>
        <ImportButton entityType="opportunities" onComplete={fetchData} />
        <ColumnSelector columns={OPP_COLUMNS} visibleKeys={visibleCols} onChange={setVisibleCols} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-50 max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-(--muted-foreground)" />
          <input type="text" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearch()} placeholder="Search by name or contact..." className={`${selectClass} w-full pl-8`} />
        </div>
        <select value={filters.stage} onChange={(e) => handleFilterChange('stage', e.target.value)} className={selectClass}>
          <option value="">All Stages</option>
          {filterOptions.stages.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)} className={selectClass}>
          <option value="">All Statuses</option>
          <option value="open">Open</option><option value="won">Won</option><option value="lost">Lost</option><option value="abandoned">Abandoned</option>
        </select>
        <select value={filters.assigned_to} onChange={(e) => handleFilterChange('assigned_to', e.target.value)} className={selectClass}>
          <option value="">All Users</option>
          {filterOptions.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        {hasFilters && (
          <button onClick={() => { setFilters({ search: '', stage: '', status: '', assigned_to: '' }); setSearchInput(''); setPage(1) }} className="text-xs text-(--muted-foreground) hover:text-(--foreground) underline">Clear filters</button>
        )}
      </div>

      {!data || (data.total === 0 && !hasFilters) ? (
        loading ? <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-(--muted-foreground)" /></div> : <EmptyState />
      ) : (
        <>
          <div className="rounded-lg border border-(--border) bg-(--card) overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-(--border) bg-(--muted)">
                    {OPP_COLUMNS.filter((c) => show(c.key)).map((col) => (
                      <th key={col.key} className={`${col.key === 'value' ? 'text-right' : 'text-left'} px-4 py-2`}>
                        <SortableHeader label={col.label} field={col.key} currentSort={sort} currentOrder={order} onSort={handleSort} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className={loading ? 'opacity-50' : ''}>
                  {data.opportunities.map((opp) => (
                    <tr key={opp.id} className="border-b border-(--border) last:border-0 hover:bg-(--accent)">
                      {OPP_COLUMNS.filter((c) => show(c.key)).map((col) => (
                        <React.Fragment key={col.key}>{renderCell(opp, col.key)}</React.Fragment>
                      ))}
                    </tr>
                  ))}
                  {data.opportunities.length === 0 && (
                    <tr><td colSpan={visibleCount} className="px-4 py-8 text-center text-sm text-(--muted-foreground)">No opportunities match the current filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} limit={data.limit} onPageChange={setPage} />
        </>
      )}
      <SyncTimestamp timestamp={latestSync} />
    </div>
  )
}
