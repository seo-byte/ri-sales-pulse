import { useState, useRef, useMemo } from 'react'
import { Upload, X, FileSpreadsheet, Loader2, CheckCircle2, AlertCircle, ArrowRight, ArrowLeft } from 'lucide-react'
import { apiFetch } from '@/lib/api'

interface ImportDialogProps {
  entityType: 'contacts' | 'opportunities'
  onComplete: () => void
}

interface ImportResult {
  imported: number
  skipped: number
  errors: string[]
}

type Step = 'upload' | 'map' | 'result'

const CONTACT_TARGET_FIELDS = [
  { value: '', label: '-- Skip this column --' },
  { value: 'id', label: 'ID' },
  { value: 'name', label: 'Full Name' },
  { value: 'first_name', label: 'First Name' },
  { value: 'last_name', label: 'Last Name' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'company', label: 'Company' },
  { value: 'tags', label: 'Tags (semicolon-separated)' },
  { value: 'assigned_to', label: 'Assigned To (user ID)' },
  { value: 'temperature', label: 'Temperature' },
  { value: 'qualification', label: 'Qualification' },
  { value: 'date_of_birth', label: 'Date of Birth' },
  { value: 'address', label: 'Address' },
  { value: 'city', label: 'City' },
  { value: 'state', label: 'State' },
  { value: 'postal_code', label: 'Postal Code' },
  { value: 'country', label: 'Country' },
  { value: 'source', label: 'Source' },
  { value: 'website', label: 'Website' },
  { value: '__custom', label: 'Custom Field' },
]

const OPP_TARGET_FIELDS = [
  { value: '', label: '-- Skip this column --' },
  { value: 'id', label: 'Opportunity ID' },
  { value: 'name', label: 'Opportunity Name' },
  { value: 'pipeline_id', label: 'Pipeline ID' },
  { value: 'stage_id', label: 'Pipeline Stage ID' },
  { value: 'stage_name', label: 'Stage Name' },
  { value: 'status', label: 'Status' },
  { value: 'contact_id', label: 'Contact ID' },
  { value: 'contact_name', label: 'Contact Name' },
  { value: 'contact_phone', label: 'Contact Phone' },
  { value: 'contact_email', label: 'Contact Email' },
  { value: 'assigned_to', label: 'Assigned To (user ID)' },
  { value: 'assigned_name', label: 'Assigned To (name)' },
  { value: 'monetary_value', label: 'Lead Value / Monetary Value' },
  { value: 'source', label: 'Source' },
  { value: 'lost_reason_id', label: 'Lost Reason ID' },
  { value: 'lost_reason_name', label: 'Lost Reason Name' },
  { value: 'followers', label: 'Followers' },
  { value: 'notes', label: 'Notes' },
  { value: 'tags', label: 'Tags' },
  { value: 'engagement_score', label: 'Engagement Score' },
  { value: 'company_name', label: 'Company Name (SEO)' },
  { value: 'website', label: 'Website' },
  { value: 'recurring_deal', label: 'Recurring Deal' },
  { value: 'city', label: 'City' },
  { value: 'address', label: 'Address' },
  { value: 'closing_percent', label: '% Closing Guess' },
  { value: 'reason', label: 'Reason' },
  { value: 'contact_owner', label: 'Contact Owner (Custom)' },
  { value: 'next_follow_up_date', label: 'Next Follow Up Date' },
  { value: 'reason_won', label: 'Reason Won' },
  { value: 'priority_score', label: 'Priority Score (pulse)' },
  { value: 'temperature', label: 'Temperature (pulse)' },
  { value: 'created_at', label: 'Created At' },
  { value: 'updated_at', label: 'Updated At' },
  { value: '__custom', label: 'Custom Field' },
]

/** Simple CSV parser for the frontend preview */
function parseCsvPreview(csv: string): { headers: string[]; rows: string[][] } {
  const lines: string[][] = []
  let current: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') { inQuotes = false }
      else { field += ch }
    } else {
      if (ch === '"') { inQuotes = true }
      else if (ch === ',') { current.push(field.trim()); field = '' }
      else if (ch === '\n' || (ch === '\r' && csv[i + 1] === '\n')) {
        current.push(field.trim())
        if (current.some((c) => c !== '')) lines.push(current)
        current = []; field = ''
        if (ch === '\r') i++
      } else { field += ch }
    }
  }
  current.push(field.trim())
  if (current.some((c) => c !== '')) lines.push(current)

  if (lines.length === 0) return { headers: [], rows: [] }
  return { headers: lines[0], rows: lines.slice(1) }
}

/** Auto-guess a target field from a CSV header name */
function guessMapping(header: string, targetFields: { value: string; label: string }[]): string {
  const h = header.toLowerCase().replace(/[\s_-]+/g, '_').trim()
  // Direct match on value
  const direct = targetFields.find((f) => f.value === h)
  if (direct) return direct.value

  // Common aliases — covers both contacts and opportunities CSV headers
  const aliases: Record<string, string> = {
    // Contact fields
    'full_name': 'name',
    'firstname': 'first_name',
    'first': 'first_name',
    'lastname': 'last_name',
    'last': 'last_name',
    'e_mail': 'email',
    'email_address': 'email',
    'telephone': 'phone',
    'phone_number': 'phone',
    'mobile': 'phone',
    'cell': 'phone',
    'organization': 'company',
    'company_name': 'company',
    'business': 'company',
    'zip': 'postal_code',
    'zip_code': 'postal_code',
    'zipcode': 'postal_code',
    'addr': 'address',
    'street': 'address',
    'address1': 'address',
    'street_address': 'address',
    'st': 'state',
    'prov': 'state',
    'province': 'state',
    'tag': 'tags',
    'label': 'tags',
    'src': 'source',
    'lead_source': 'source',
    'url': 'website',
    'web': 'website',
    'site': 'website',
    'dob': 'date_of_birth',
    'birthday': 'date_of_birth',
    'birth_date': 'date_of_birth',
    'value': 'monetary_value',
    'amount': 'monetary_value',
    'deal_value': 'monetary_value',
    'stage': 'stage_name',
    'pipeline_stage': 'stage_name',
    'pipeline': 'pipeline_id',
    'contact': 'contact_id',
    'owner': 'assigned_to',
    'assigned': 'assigned_to',
    'rep': 'assigned_to',
    'created': 'created_at',
    'updated': 'updated_at',
    'date_created': 'created_at',
    // GHL Opportunity export headers
    'opportunity_name': 'name',
    'opportunity_id': 'id',
    'contact_name': 'contact_name',
    'lead_value': 'monetary_value',
    'created_on': 'created_at',
    'updated_on': 'updated_at',
    'lost_reason_id': 'lost_reason_id',
    'lost_reason_name': 'lost_reason_name',
    'engagement_score': 'engagement_score',
    'seo_company_name': 'company_name',
    'recurring_deal': 'recurring_deal',
    '%_closing_guess': 'closing_percent',
    'contact_owner_(custom)': 'contact_owner',
    'next_follow_up_date': 'next_follow_up_date',
    'reason_won?': 'reason_won',
    'reason_won?_': 'reason_won',
    'pulse_temperature': 'temperature',
    'pulse_priority_score': 'priority_score',
    'pipeline_stage_id': 'stage_id',
    'days_since_last_stage_change_date': '__skip',
    'days_since_last_stage_change_date_': '__skip',
    'days_since_last_status_change_date': '__skip',
    'days_since_last_status_change_date_': '__skip',
    'days_since_last_updated': '__skip',
    'days_since_last_updated_': '__skip',
  }

  if (aliases[h]) {
    const match = targetFields.find((f) => f.value === aliases[h])
    if (match) return match.value
  }

  // Partial match
  for (const f of targetFields) {
    if (f.value && h.includes(f.value)) return f.value
  }

  return ''
}

export function ImportButton({ entityType, onComplete }: ImportDialogProps) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [csvText, setCsvText] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mapping, setMapping] = useState<Record<number, string>>({})
  const inputRef = useRef<HTMLInputElement>(null)

  const targetFields = entityType === 'contacts' ? CONTACT_TARGET_FIELDS : OPP_TARGET_FIELDS
  const label = entityType === 'contacts' ? 'Contacts' : 'Opportunities'

  const parsed = useMemo(() => {
    if (!csvText) return { headers: [], rows: [] }
    return parseCsvPreview(csvText)
  }, [csvText])

  const previewRows = parsed.rows.slice(0, 5)

  const reset = () => {
    setFile(null)
    setCsvText('')
    setResult(null)
    setError(null)
    setImporting(false)
    setMapping({})
    setStep('upload')
  }

  const close = () => {
    setOpen(false)
    if (result && result.imported > 0) onComplete()
    reset()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    setError(null)
    setResult(null)
    const text = await f.text()
    setCsvText(text)

    // Parse headers and auto-guess mapping
    const { headers } = parseCsvPreview(text)
    const autoMap: Record<number, string> = {}
    for (let i = 0; i < headers.length; i++) {
      autoMap[i] = guessMapping(headers[i], targetFields)
    }
    setMapping(autoMap)
    setStep('map')
  }

  const updateMapping = (colIndex: number, value: string) => {
    setMapping((prev) => ({ ...prev, [colIndex]: value }))
  }

  const mappedCount = Object.values(mapping).filter((v) => v !== '').length

  const handleImport = async () => {
    setImporting(true)
    setError(null)
    setResult(null)

    try {
      // Build mapping object: { csvColumnIndex -> targetField }
      const fieldMapping: Record<string, string> = {}
      for (const [idx, target] of Object.entries(mapping)) {
        if (target) {
          const csvHeader = parsed.headers[parseInt(idx)]
          if (csvHeader) fieldMapping[csvHeader] = target
        }
      }

      const res = await apiFetch<ImportResult>(`/records/import/${entityType}`, {
        method: 'POST',
        body: JSON.stringify({ csv: csvText, mapping: fieldMapping })
      })
      setResult(res)
      setStep('result')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  const selectClass = 'w-full rounded-md border border-(--border) bg-(--card) px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-(--ring)'

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-md border border-(--border) bg-(--card) px-2.5 py-1.5 text-xs font-medium hover:bg-(--accent)"
      >
        <Upload className="h-3.5 w-3.5" />
        Import
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className={`w-full rounded-xl border border-(--border) bg-(--card) shadow-xl ${step === 'map' ? 'max-w-2xl' : 'max-w-md'}`}>
            {/* Header */}
            <div className="flex items-center justify-between border-b border-(--border) px-5 py-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold">Import {label}</h3>
                {step !== 'upload' && (
                  <div className="flex items-center gap-1 text-[11px] text-(--muted-foreground)">
                    <span className={step === 'upload' ? 'font-semibold text-(--foreground)' : ''}>Upload</span>
                    <ArrowRight className="h-3 w-3" />
                    <span className={step === 'map' ? 'font-semibold text-(--foreground)' : ''}>Map Fields</span>
                    <ArrowRight className="h-3 w-3" />
                    <span className={step === 'result' ? 'font-semibold text-(--foreground)' : ''}>Results</span>
                  </div>
                )}
              </div>
              <button onClick={close} className="rounded-md p-1 hover:bg-(--accent)">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step: Upload */}
            {step === 'upload' && (
              <div className="px-5 py-4 space-y-4">
                <p className="text-xs text-(--muted-foreground) leading-relaxed">
                  Upload a CSV file to import {entityType}. You'll map columns to fields in the next step.
                </p>
                <div
                  onClick={() => inputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-(--border) px-6 py-8 text-center hover:border-(--ring) hover:bg-(--accent)/50 transition-colors"
                >
                  <FileSpreadsheet className="h-8 w-8 text-(--muted-foreground)" />
                  <p className="text-sm font-medium">Click to select CSV file</p>
                  <p className="text-xs text-(--muted-foreground)">.csv files only</p>
                  <input ref={inputRef} type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
                </div>
              </div>
            )}

            {/* Step: Map Fields */}
            {step === 'map' && (
              <div className="px-5 py-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium">Map CSV columns to {label.toLowerCase()} fields</p>
                    <p className="text-[11px] text-(--muted-foreground) mt-0.5">
                      {file?.name} — {parsed.headers.length} columns, {parsed.rows.length} rows — {mappedCount} mapped
                    </p>
                  </div>
                  <button
                    onClick={() => { setStep('upload'); setFile(null); setCsvText(''); setMapping({}) }}
                    className="inline-flex items-center gap-1 text-xs text-(--muted-foreground) hover:text-(--foreground)"
                  >
                    <ArrowLeft className="h-3 w-3" /> Change file
                  </button>
                </div>

                {/* Mapping table */}
                <div className="max-h-80 overflow-y-auto rounded-lg border border-(--border)">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-(--muted)">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium text-(--muted-foreground) w-1/3">CSV Column</th>
                        <th className="text-left px-3 py-2 font-medium text-(--muted-foreground)">Maps To</th>
                        <th className="text-left px-3 py-2 font-medium text-(--muted-foreground) w-1/3">Preview</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.headers.map((header, idx) => {
                        const target = mapping[idx] ?? ''
                        const previewVal = previewRows[0]?.[idx] ?? ''
                        return (
                          <tr key={idx} className="border-t border-(--border)">
                            <td className="px-3 py-2">
                              <span className="font-medium">{header}</span>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={target}
                                onChange={(e) => updateMapping(idx, e.target.value)}
                                className={`${selectClass} ${target ? '' : 'text-(--muted-foreground)'}`}
                              >
                                {targetFields.map((f) => (
                                  <option key={f.value} value={f.value}>{f.label}</option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 text-(--muted-foreground) truncate max-w-40" title={previewVal}>
                              {previewVal || <span className="italic">empty</span>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Preview rows */}
                {previewRows.length > 1 && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-(--muted-foreground) hover:text-(--foreground)">
                      Preview more rows ({Math.min(5, parsed.rows.length)} of {parsed.rows.length})
                    </summary>
                    <div className="mt-2 max-h-32 overflow-auto rounded border border-(--border)">
                      <table className="w-full text-xs">
                        <thead className="bg-(--muted)">
                          <tr>
                            <th className="px-2 py-1 text-left font-medium text-(--muted-foreground)">#</th>
                            {parsed.headers.map((h, i) => (
                              <th key={i} className="px-2 py-1 text-left font-medium text-(--muted-foreground) truncate max-w-24">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {previewRows.map((row, ri) => (
                            <tr key={ri} className="border-t border-(--border)">
                              <td className="px-2 py-1 text-(--muted-foreground)">{ri + 1}</td>
                              {row.map((cell, ci) => (
                                <td key={ci} className="px-2 py-1 truncate max-w-24">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}

                {error && (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}
              </div>
            )}

            {/* Step: Result */}
            {step === 'result' && result && (
              <div className="px-5 py-4 space-y-4">
                <div className="rounded-lg border border-(--border) bg-(--muted) p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <span className="font-semibold">Import complete</span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 pt-2">
                    <div>
                      <p className="text-lg font-bold text-green-600">{result.imported}</p>
                      <p className="text-xs text-(--muted-foreground)">Imported</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-(--muted-foreground)">{result.skipped}</p>
                      <p className="text-xs text-(--muted-foreground)">Skipped</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-red-500">{result.errors.length}</p>
                      <p className="text-xs text-(--muted-foreground)">Errors</p>
                    </div>
                  </div>
                  {result.errors.length > 0 && (
                    <div className="mt-3 max-h-32 overflow-y-auto text-xs text-red-600 border-t border-(--border) pt-2">
                      {result.errors.slice(0, 20).map((e, i) => <p key={i}>{e}</p>)}
                      {result.errors.length > 20 && <p className="mt-1 font-medium">...and {result.errors.length - 20} more</p>}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-(--border) px-5 py-3">
              <button onClick={close} className="rounded-md border border-(--border) px-3 py-1.5 text-xs font-medium hover:bg-(--accent)">
                {step === 'result' ? 'Done' : 'Cancel'}
              </button>
              {step === 'map' && (
                <button
                  onClick={handleImport}
                  disabled={mappedCount === 0 || importing}
                  className="inline-flex items-center gap-1.5 rounded-md bg-(--primary) px-3 py-1.5 text-xs font-medium text-(--primary-foreground) hover:opacity-90 disabled:opacity-50"
                >
                  {importing
                    ? <><Loader2 className="h-3 w-3 animate-spin" /> Importing...</>
                    : <><Upload className="h-3 w-3" /> Import {parsed.rows.length} rows</>
                  }
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
