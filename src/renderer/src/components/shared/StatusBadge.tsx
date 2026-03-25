const STATUS_STYLES: Record<string, string> = {
  open: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  won: 'bg-blue-100 text-blue-700 border-blue-200',
  lost: 'bg-red-100 text-red-700 border-red-200',
  abandoned: 'bg-zinc-100 text-zinc-500 border-zinc-200'
}

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase()
  const style = STATUS_STYLES[key] ?? 'bg-zinc-100 text-zinc-500 border-zinc-200'

  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${style}`}>
      {status}
    </span>
  )
}
