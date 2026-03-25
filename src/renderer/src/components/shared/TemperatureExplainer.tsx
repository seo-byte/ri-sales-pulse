import { Info } from 'lucide-react'
import { Tooltip } from './Tooltip'

const TEMP_INFO = [
  { label: 'Hot', color: 'bg-red-500', desc: 'Contacted within the last 7 days. High engagement, ready to act.' },
  { label: 'Warm', color: 'bg-yellow-500', desc: '8-30 days since last contact. Still interested but needs follow-up.' },
  { label: 'Cold', color: 'bg-blue-500', desc: '31-90 days since last contact. Re-engagement needed.' },
  { label: 'Dead', color: 'bg-zinc-400', desc: '90+ days with no contact. Candidate for reassignment or archival.' },
]

export function TemperatureExplainer() {
  return (
    <Tooltip
      content={
        <div className="space-y-2.5">
          <p className="font-semibold text-sm text-(--foreground)">Temperature Levels</p>
          <p className="text-(--muted-foreground) leading-relaxed">
            Temperature is computed from recency of last contact with the lead.
          </p>
          <div className="space-y-2 pt-1">
            {TEMP_INFO.map((t) => (
              <div key={t.label} className="flex gap-2">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${t.color}`} />
                <div>
                  <span className="font-medium text-(--foreground)">{t.label}</span>
                  <span className="text-(--muted-foreground)"> — {t.desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      }
    >
      <Info className="h-3.5 w-3.5 text-(--muted-foreground) cursor-help hover:text-(--foreground)" />
    </Tooltip>
  )
}
