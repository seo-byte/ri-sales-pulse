import { useState } from 'react'
import { Plug, CheckCircle2, XCircle, Loader2 } from 'lucide-react'
import { apiFetch } from '@/lib/api'

interface ConnectionResult {
  ok: boolean
  locationName?: string
  error?: string
}

export function ConnectionTest() {
  const [result, setResult] = useState<ConnectionResult | null>(null)
  const [testing, setTesting] = useState(false)

  const runTest = async () => {
    setTesting(true)
    setResult(null)
    try {
      const res = await apiFetch<ConnectionResult>('/config/connection-test')
      setResult(res)
    } catch (err) {
      setResult({ ok: false, error: err instanceof Error ? err.message : 'Unknown error' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-medium text-[var(--muted-foreground)]">GHL Connection</h2>
        <Plug className="h-4 w-4 text-[var(--muted-foreground)]" />
      </div>
      <div className="space-y-3">
        <button
          onClick={runTest}
          disabled={testing}
          className="inline-flex items-center gap-2 rounded-md bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-50"
        >
          {testing ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              Testing...
            </>
          ) : (
            'Test Connection'
          )}
        </button>

        {result && (
          <div className="flex items-center gap-2">
            {result.ok ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-sm text-green-700">
                  Connected{result.locationName ? `: ${result.locationName}` : ''}
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-red-500" />
                <span className="text-xs text-red-600">{result.error}</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
