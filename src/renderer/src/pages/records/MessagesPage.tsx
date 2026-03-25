import { useState, useEffect, useCallback } from 'react'
import { MessageSquare, Loader2, Search, Mail, Phone, MessageCircle, ArrowDownLeft, ArrowUpRight, ExternalLink } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { formatRelative, formatDateTime } from '@/lib/date'
import { EmptyState } from '@/components/shared/EmptyState'
import { Pagination } from '@/components/shared/Pagination'

interface Message {
  id: string
  conversation_id: string
  contact_id: string
  type: string | null
  direction: string | null
  content_type: string | null
  body: string | null
  date_added: string
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
}

interface MessagesResponse {
  messages: Message[]
  total: number
  page: number
  limit: number
  totalPages: number
}

function TypeIcon({ type }: { type: string | null }) {
  switch (type?.toUpperCase()) {
    case 'TYPE_EMAIL': case 'EMAIL': return <Mail className="h-3.5 w-3.5 text-blue-500" />
    case 'TYPE_CALL': case 'CALL': return <Phone className="h-3.5 w-3.5 text-green-500" />
    case 'TYPE_SMS': case 'SMS': return <MessageCircle className="h-3.5 w-3.5 text-purple-500" />
    default: return <MessageSquare className="h-3.5 w-3.5 text-(--muted-foreground)" />
  }
}

function formatType(type: string | null): string {
  if (!type) return 'Unknown'
  return type.replace(/^TYPE_/, '').replace(/_/g, ' ')
}

// timeAgo replaced by formatRelative from @/lib/date

export function MessagesPage() {
  const [data, setData] = useState<MessagesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [directionFilter, setDirectionFilter] = useState('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page), limit: '50',
        ...(search && { search }),
        ...(typeFilter && { type: typeFilter }),
        ...(directionFilter && { direction: directionFilter })
      })
      setData(await apiFetch<MessagesResponse>(`/records/messages?${params}`))
    } catch { /* keep existing */ }
    finally { setLoading(false) }
  }, [page, search, typeFilter, directionFilter])

  useEffect(() => { fetchData() }, [fetchData])

  const handleSearch = () => { setSearch(searchInput); setPage(1) }
  const hasFilters = search || typeFilter || directionFilter

  const selectClass = 'rounded-md border border-(--border) bg-(--card) px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-(--ring)'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <MessageSquare className="h-5 w-5 text-(--muted-foreground)" />
        <div>
          <h2 className="text-xl font-semibold">Messages</h2>
          <p className="text-sm text-(--muted-foreground)">
            {data ? `${data.total.toLocaleString()} messages synced` : 'Loading...'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-50 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-(--muted-foreground)" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search by contact name, phone, or message..."
            className={`${selectClass} w-full pl-8`}
          />
        </div>
        <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1) }} className={selectClass}>
          <option value="">All Types</option>
          <option value="TYPE_SMS">SMS</option>
          <option value="TYPE_EMAIL">Email</option>
          <option value="TYPE_CALL">Call</option>
        </select>
        <select value={directionFilter} onChange={(e) => { setDirectionFilter(e.target.value); setPage(1) }} className={selectClass}>
          <option value="">All Directions</option>
          <option value="inbound">Inbound</option>
          <option value="outbound">Outbound</option>
        </select>
        {hasFilters && (
          <button
            onClick={() => { setSearch(''); setSearchInput(''); setTypeFilter(''); setDirectionFilter(''); setPage(1) }}
            className="text-xs text-(--muted-foreground) hover:text-(--foreground) underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Message list */}
      {!data || (data.total === 0 && !hasFilters) ? (
        loading ? (
          <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-(--muted-foreground)" /></div>
        ) : (
          <EmptyState message="No messages synced yet. Run a message sync from the Dashboard." />
        )
      ) : data.messages.length === 0 ? (
        <EmptyState message="No messages match the current filters." />
      ) : (
        <>
          <div className="space-y-1.5">
            {data.messages.map((msg) => {
              const isInbound = msg.direction === 'inbound'
              const isCall = msg.type?.toUpperCase() === 'TYPE_CALL' || msg.type?.toUpperCase() === 'CALL'

              return (
                <div key={msg.id} className="flex gap-3 rounded-lg border border-(--border) bg-(--card) px-4 py-3 hover:bg-(--accent)/50">
                  {/* Type icon */}
                  <div className="shrink-0 pt-1"><TypeIcon type={msg.type} /></div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      {/* Contact name */}
                      <span className="text-sm font-medium truncate max-w-48">
                        {msg.contact_name ?? 'Unknown Contact'}
                      </span>

                      {/* Type badge */}
                      <span className="shrink-0 rounded-full bg-(--muted) px-2 py-px text-[10px] font-medium text-(--muted-foreground)">
                        {formatType(msg.type)}
                      </span>

                      {/* Direction */}
                      <span className={`shrink-0 inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[10px] font-medium ${
                        isInbound ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {isInbound
                          ? <><ArrowDownLeft className="h-2.5 w-2.5" /> In</>
                          : <><ArrowUpRight className="h-2.5 w-2.5" /> Out</>
                        }
                      </span>

                      {/* Phone for calls */}
                      {isCall && msg.contact_phone && (
                        <span className="text-xs text-(--muted-foreground) tabular-nums">
                          {isInbound ? `${msg.contact_phone} called` : `Called ${msg.contact_phone}`}
                        </span>
                      )}

                      {/* Timestamp */}
                      <span className="ml-auto shrink-0 text-xs text-(--muted-foreground)" title={formatDateTime(msg.date_added)}>
                        {formatRelative(msg.date_added)}
                      </span>
                    </div>

                    {/* Body */}
                    {msg.body ? (
                      <p className="text-xs text-(--foreground) line-clamp-2 leading-relaxed">{msg.body}</p>
                    ) : (
                      <p className="text-xs text-(--muted-foreground) italic">
                        {isCall ? 'Phone call' : 'No message body'}
                      </p>
                    )}

                    {/* Contact details line */}
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-(--muted-foreground)">
                      {msg.contact_phone && <span className="tabular-nums">{msg.contact_phone}</span>}
                      {msg.contact_email && <span className="truncate">{msg.contact_email}</span>}
                      {msg.contact_id && (
                        <a
                          href={`https://app.gohighlevel.com/v2/location/g6zCuamu3IQInY1ympGx/contacts/detail/${msg.contact_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-0.5 text-blue-500 hover:text-blue-700 hover:underline"
                          title="Open in GHL"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>GHL</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} limit={data.limit} onPageChange={setPage} />
        </>
      )}
    </div>
  )
}
