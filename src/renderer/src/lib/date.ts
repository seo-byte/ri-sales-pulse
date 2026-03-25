const TZ = 'America/Chicago'

/** Format ISO date to Chicago time: "3/24/2026, 11:30 AM" */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '--'
  return new Date(iso).toLocaleString('en-US', { timeZone: TZ })
}

/** Format ISO date to Chicago date only: "3/24/2026" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '--'
  return new Date(iso).toLocaleDateString('en-US', { timeZone: TZ })
}

/** Format ISO date to Chicago time only: "11:30:45 AM" */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '--'
  return new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ })
}

/** Format ISO date to compact Chicago time: "11:30 AM" */
export function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return '--'
  return new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
}

/** Format ISO date to log timestamp: "11:30:45.123" (24h, Chicago) */
export function formatLogTimestamp(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    timeZone: TZ,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3
  } as Intl.DateTimeFormatOptions)
}

/** Relative time: "2 hours ago", "3 days ago" */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '--'
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}
