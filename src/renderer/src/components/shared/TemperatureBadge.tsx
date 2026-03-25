const TEMP_STYLES: Record<string, string> = {
  hot: 'bg-red-100 text-red-700 border-red-200',
  warm: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  cold: 'bg-blue-100 text-blue-700 border-blue-200',
  dead: 'bg-zinc-100 text-zinc-500 border-zinc-200'
}

const TEMP_LABELS: Record<string, string> = {
  hot: 'Hot',
  warm: 'Warm',
  cold: 'Cold',
  dead: 'Dead'
}

export function TemperatureBadge({ temperature }: { temperature: string | null }) {
  if (!temperature) return <span className="text-xs text-(--muted-foreground)">--</span>

  const key = temperature.toLowerCase()
  const style = TEMP_STYLES[key] ?? 'bg-zinc-100 text-zinc-500 border-zinc-200'
  const label = TEMP_LABELS[key] ?? temperature

  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${style}`}>
      {label}
    </span>
  )
}
