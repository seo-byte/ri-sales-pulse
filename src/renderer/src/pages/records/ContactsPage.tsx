import React, { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react'
import { Contact, Loader2, Search, Mail, Phone, MessageCircle, MessageSquare, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { formatDate, formatDateTime } from '@/lib/date'
import { EmptyState } from '@/components/shared/EmptyState'
import { SyncTimestamp } from '@/components/shared/SyncTimestamp'
import { Pagination } from '@/components/shared/Pagination'
import { SortableHeader } from '@/components/shared/SortableHeader'
import { TemperatureBadge } from '@/components/shared/TemperatureBadge'
import { ColumnSelector, useColumnVisibility, type ColumnDef } from '@/components/shared/ColumnSelector'
import { TemperatureExplainer } from '@/components/shared/TemperatureExplainer'
import { ImportButton } from '@/components/shared/ImportDialog'

interface ContactRecord {
  id: string
  name: string
  first_name: string | null
  last_name: string | null
  email: string | null
  phone: string | null
  company: string | null
  temperature: string | null
  qualification: string | null
  priority_score: number | null
  assigned_to_name: string | null
  assigned_to: string | null
  last_contacted_at: string | null
  days_since_contact: number | null
  date_of_birth: string | null
  address: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  country: string | null
  source: string | null
  website: string | null
  tags: string | null
  custom_fields: string | null
  synced_at: string
  written_back_at: string | null
}

interface ContactResponse {
  contacts: ContactRecord[]
  total: number
  page: number
  limit: number
  totalPages: number
}

interface Filters {
  search: string
  temperature: string
  assigned_to: string
}

// Fixed columns that always exist on contacts
const BASE_COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Name', group: 'Core' },
  { key: 'first_name', label: 'First Name', group: 'Core', defaultVisible: false },
  { key: 'last_name', label: 'Last Name', group: 'Core', defaultVisible: false },
  { key: 'email', label: 'Email', group: 'Core' },
  { key: 'phone', label: 'Phone', group: 'Core' },
  { key: 'company', label: 'Company', group: 'Core' },
  { key: 'temperature', label: 'Temperature', group: 'Pulse' },
  { key: 'qualification', label: 'Qualification', group: 'Pulse', defaultVisible: false },
  { key: 'priority_score', label: 'Priority Score', group: 'Pulse', defaultVisible: false },
  { key: 'assigned_to', label: 'Assigned To', group: 'Core' },
  { key: 'last_contacted_at', label: 'Last Contacted', group: 'Activity' },
  { key: 'days_since_contact', label: 'Days Since Contact', group: 'Activity', defaultVisible: false },
  { key: 'date_of_birth', label: 'Date of Birth', group: 'Details', defaultVisible: false },
  { key: 'address', label: 'Address', group: 'Details', defaultVisible: false },
  { key: 'city', label: 'City', group: 'Details', defaultVisible: false },
  { key: 'state', label: 'State', group: 'Details', defaultVisible: false },
  { key: 'postal_code', label: 'Postal Code', group: 'Details', defaultVisible: false },
  { key: 'country', label: 'Country', group: 'Details', defaultVisible: false },
  { key: 'source', label: 'Source', group: 'Details', defaultVisible: false },
  { key: 'website', label: 'Website', group: 'Details', defaultVisible: false },
  { key: 'tags', label: 'Tags', group: 'Details', defaultVisible: false },
  { key: 'synced_at', label: 'Synced', group: 'System', defaultVisible: false },
  { key: 'written_back_at', label: 'Written Back', group: 'System', defaultVisible: false },
]

interface InlineMessage {
  id: string
  type: string | null
  direction: string | null
  body: string | null
  date_added: string
}

function ContactMessagePreview({ contactId, contactPhone, colSpan }: { contactId: string; contactPhone: string | null; colSpan: number }) {
  const [messages, setMessages] = useState<InlineMessage[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<{ messages: InlineMessage[] }>(`/records/contacts/${contactId}/messages?limit=5`)
      .then((d) => setMessages(d.messages))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [contactId])

  const typeIcon = (type: string | null) => {
    switch (type?.toUpperCase()) {
      case 'TYPE_EMAIL': case 'EMAIL': return <Mail className="h-3 w-3 text-blue-500" />
      case 'TYPE_CALL': case 'CALL': return <Phone className="h-3 w-3 text-green-500" />
      case 'TYPE_SMS': case 'SMS': return <MessageCircle className="h-3 w-3 text-purple-500" />
      default: return <MessageSquare className="h-3 w-3 text-(--muted-foreground)" />
    }
  }

  const formatType = (type: string | null) => type ? type.replace(/^TYPE_/, '') : 'Unknown'

  return (
    <tr>
      <td colSpan={colSpan} className="bg-(--muted)/50 px-4 py-3">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-(--muted-foreground)">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <p className="text-xs text-(--muted-foreground)">No messages synced for this contact.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-(--muted-foreground) uppercase tracking-wider">Latest Messages</p>
            {messages.map((msg) => {
              const isCall = msg.type?.toUpperCase() === 'TYPE_CALL' || msg.type?.toUpperCase() === 'CALL'
              const isInbound = msg.direction === 'inbound'
              return (
                <div key={msg.id} className="flex gap-2.5 text-xs">
                  <div className="shrink-0 pt-0.5">{typeIcon(msg.type)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium">{formatType(msg.type)}</span>
                      <span className={`rounded-full px-1.5 py-px text-[10px] font-medium ${
                        isInbound ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {isInbound ? 'Inbound' : 'Outbound'}
                      </span>
                      {isCall && contactPhone && (
                        <span className="text-(--muted-foreground) tabular-nums">
                          {isInbound
                            ? `${contactPhone} → You`
                            : `You → ${contactPhone}`
                          }
                        </span>
                      )}
                      <span className="ml-auto text-(--muted-foreground)">
                        {formatDateTime(msg.date_added)}
                      </span>
                    </div>
                    {msg.body ? (
                      <p className="text-(--foreground) line-clamp-2 leading-relaxed">{msg.body}</p>
                    ) : (
                      <p className="text-(--muted-foreground) italic">{isCall ? 'Phone call' : 'No message body'}</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </td>
    </tr>
  )
}

function formatCustomFieldKey(key: string): string {
  // Turn "contact.some_field_name" or "some_field_name" into "Some Field Name"
  const name = key.includes('.') ? key.split('.').pop()! : key
  return name
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function ContactsPage() {
  const [data, setData] = useState<ContactResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('name')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [filters, setFilters] = useState<Filters>({ search: '', temperature: '', assigned_to: '' })
  const [searchInput, setSearchInput] = useState('')
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [customFields, setCustomFields] = useState<{ key: string; name: string | null }[]>([])

  // Fetch filter options and custom field keys once
  useEffect(() => {
    apiFetch<{ users: { id: string; name: string }[] }>('/records/users').then((d) => setUsers(d.users)).catch(() => {})
    apiFetch<{ fields: { key: string; name: string | null }[] }>('/records/contact-fields').then((d) => setCustomFields(d.fields)).catch(() => {})
  }, [])

  // Build full column list including custom fields
  const allColumns = useMemo<ColumnDef[]>(() => {
    const cfCols: ColumnDef[] = customFields.map((cf) => ({
      key: `cf:${cf.key}`,
      label: cf.name ?? formatCustomFieldKey(cf.key),
      group: 'Custom Fields',
      defaultVisible: false
    }))
    return [...BASE_COLUMNS, ...cfCols]
  }, [customFields])

  const [visibleCols, setVisibleCols] = useColumnVisibility('contact-columns', allColumns)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page), limit: '50', sort, order,
        ...(filters.search && { search: filters.search }),
        ...(filters.temperature && { temperature: filters.temperature }),
        ...(filters.assigned_to && { assigned_to: filters.assigned_to })
      })
      setData(await apiFetch<ContactResponse>(`/records/contacts?${params}`))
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
  const hasFilters = filters.search || filters.temperature || filters.assigned_to

  const show = (key: string) => visibleCols.has(key)
  const activeCols = allColumns.filter((c) => show(c.key))

  const selectClass = 'rounded-md border border-(--border) bg-(--card) px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-(--ring)'
  const latestSync = data?.contacts?.[0]?.synced_at ?? null

  const getCustomFieldValue = (contact: ContactRecord, cfKey: string): string => {
    if (!contact.custom_fields) return '--'
    try {
      const parsed = JSON.parse(contact.custom_fields)
      const val = parsed[cfKey]
      if (val == null || val === '') return '--'
      if (typeof val === 'object') return JSON.stringify(val)
      return String(val)
    } catch { return '--' }
  }

  const renderCell = (contact: ContactRecord, key: string): ReactNode => {
    // Custom field
    if (key.startsWith('cf:')) {
      const cfKey = key.slice(3)
      return <td className="px-4 py-2.5 text-xs text-(--muted-foreground) max-w-44 truncate">{getCustomFieldValue(contact, cfKey)}</td>
    }

    switch (key) {
      case 'name': return (
        <td className="px-4 py-2.5 font-medium max-w-50">
          <div className="flex items-center gap-1.5">
            {expandedId === contact.id
              ? <ChevronDown className="h-3 w-3 shrink-0 text-(--muted-foreground)" />
              : <ChevronRight className="h-3 w-3 shrink-0 text-(--muted-foreground)" />
            }
            <span className="truncate">{contact.name}</span>
            <a
              href={`https://app.gohighlevel.com/v2/location/g6zCuamu3IQInY1ympGx/contacts/detail/${contact.id}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 text-blue-500 hover:text-blue-700"
              title="Open in GHL"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </td>
      )
      case 'first_name': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.first_name ?? '--'}</td>
      case 'last_name': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.last_name ?? '--'}</td>
      case 'email': return <td className="px-4 py-2.5 text-(--muted-foreground) max-w-44 truncate">{contact.email ?? '--'}</td>
      case 'phone': return <td className="px-4 py-2.5 text-(--muted-foreground) tabular-nums">{contact.phone ?? '--'}</td>
      case 'company': return <td className="px-4 py-2.5 text-(--muted-foreground) max-w-35 truncate">{contact.company ?? '--'}</td>
      case 'temperature': return <td className="px-4 py-2.5"><TemperatureBadge temperature={contact.temperature} /></td>
      case 'qualification': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.qualification ?? '--'}</td>
      case 'priority_score': return <td className="px-4 py-2.5 text-(--muted-foreground) tabular-nums">{contact.priority_score ?? '--'}</td>
      case 'assigned_to': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.assigned_to_name ?? '--'}</td>
      case 'last_contacted_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDate(contact.last_contacted_at)}</td>
      case 'days_since_contact': return <td className="px-4 py-2.5 text-(--muted-foreground) tabular-nums">{contact.days_since_contact ?? '--'}</td>
      case 'date_of_birth': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{contact.date_of_birth ?? '--'}</td>
      case 'address': return <td className="px-4 py-2.5 text-(--muted-foreground) max-w-44 truncate">{contact.address ?? '--'}</td>
      case 'city': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.city ?? '--'}</td>
      case 'state': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.state ?? '--'}</td>
      case 'postal_code': return <td className="px-4 py-2.5 text-(--muted-foreground) tabular-nums">{contact.postal_code ?? '--'}</td>
      case 'country': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.country ?? '--'}</td>
      case 'source': return <td className="px-4 py-2.5 text-(--muted-foreground)">{contact.source ?? '--'}</td>
      case 'website': return <td className="px-4 py-2.5 text-(--muted-foreground) max-w-44 truncate">{contact.website ?? '--'}</td>
      case 'tags': {
        const tags = contact.tags ? JSON.parse(contact.tags) : []
        return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{tags.length > 0 ? tags.join(', ') : '--'}</td>
      }
      case 'synced_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDateTime(contact.synced_at)}</td>
      case 'written_back_at': return <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">{formatDateTime(contact.written_back_at)}</td>
      default: return <td className="px-4 py-2.5 text-(--muted-foreground)">--</td>
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Contact className="h-5 w-5 text-(--muted-foreground)" />
        <div className="flex-1">
          <h2 className="text-xl font-semibold">Contacts</h2>
          <p className="text-sm text-(--muted-foreground)">{data ? `${data.total.toLocaleString()} total (excluding clients)` : 'Loading...'}</p>
        </div>
        <ImportButton entityType="contacts" onComplete={fetchData} />
        <ColumnSelector columns={allColumns} visibleKeys={visibleCols} onChange={setVisibleCols} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-50 max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-(--muted-foreground)" />
          <input type="text" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearch()} placeholder="Search name, email, company..." className={`${selectClass} w-full pl-8`} />
        </div>
        <div className="flex items-center gap-1.5">
          <select value={filters.temperature} onChange={(e) => handleFilterChange('temperature', e.target.value)} className={selectClass}>
            <option value="">All Temperatures</option>
            <option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option><option value="dead">Dead</option>
          </select>
          <TemperatureExplainer />
        </div>
        <select value={filters.assigned_to} onChange={(e) => handleFilterChange('assigned_to', e.target.value)} className={selectClass}>
          <option value="">All Users</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        {hasFilters && (
          <button onClick={() => { setFilters({ search: '', temperature: '', assigned_to: '' }); setSearchInput(''); setPage(1) }} className="text-xs text-(--muted-foreground) hover:text-(--foreground) underline">Clear filters</button>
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
                    {activeCols.map((col) => (
                      <th key={col.key} className="text-left px-4 py-2">
                        {col.key.startsWith('cf:')
                          ? <span className="text-xs font-medium text-(--muted-foreground)">{col.label}</span>
                          : <SortableHeader label={col.label} field={col.key} currentSort={sort} currentOrder={order} onSort={handleSort} />
                        }
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className={loading ? 'opacity-50' : ''}>
                  {data.contacts.map((contact) => (
                    <React.Fragment key={contact.id}>
                      <tr
                        onClick={() => setExpandedId(expandedId === contact.id ? null : contact.id)}
                        className="border-b border-(--border) last:border-0 hover:bg-(--accent) cursor-pointer"
                      >
                        {activeCols.map((col) => (
                          <React.Fragment key={col.key}>{renderCell(contact, col.key)}</React.Fragment>
                        ))}
                      </tr>
                      {expandedId === contact.id && (
                        <ContactMessagePreview
                          contactId={contact.id}
                          contactPhone={contact.phone}
                          colSpan={activeCols.length}
                        />
                      )}
                    </React.Fragment>
                  ))}
                  {data.contacts.length === 0 && (
                    <tr><td colSpan={activeCols.length} className="px-4 py-8 text-center text-sm text-(--muted-foreground)">No contacts match the current filters.</td></tr>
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
