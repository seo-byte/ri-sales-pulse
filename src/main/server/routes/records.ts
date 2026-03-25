import { Router } from 'express'
import type Database from 'better-sqlite3'

export function recordsRoutes(db: Database.Database): Router {
  const router = Router()

  // ───── Stats (sidebar badges) ─────
  router.get('/stats', (_req, res) => {
    const counts = {
      pipelines: (db.prepare<[], { c: number }>('SELECT COUNT(*) as c FROM pipelines').get())!.c,
      stages: (db.prepare<[], { c: number }>('SELECT COUNT(*) as c FROM pipeline_stages').get())!.c,
      opportunities: (db.prepare<[], { c: number }>('SELECT COUNT(*) as c FROM opportunities').get())!.c,
      users: (db.prepare<[], { c: number }>('SELECT COUNT(*) as c FROM users').get())!.c,
      contacts: (db.prepare<[], { c: number }>('SELECT COUNT(*) as c FROM contacts').get())!.c,
      messages: (db.prepare<[], { c: number }>('SELECT COUNT(*) as c FROM messages').get())!.c
    }
    res.json(counts)
  })

  // ───── Pipelines ─────
  router.get('/pipelines', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.id, p.name, p.synced_at,
                COUNT(ps.id) as stage_count
         FROM pipelines p
         LEFT JOIN pipeline_stages ps ON ps.pipeline_id = p.id
         GROUP BY p.id
         ORDER BY p.name`
      )
      .all()

    // Fetch stages per pipeline
    const stagesStmt = db.prepare(
      `SELECT id, name, position, synced_at
       FROM pipeline_stages WHERE pipeline_id = ?
       ORDER BY position`
    )

    const pipelines = rows.map((row: any) => ({
      ...row,
      stages: stagesStmt.all(row.id)
    }))

    res.json({ pipelines })
  })

  // ───── Stages ─────
  router.get('/stages', (_req, res) => {
    const stages = db
      .prepare(
        `SELECT ps.id, ps.name, ps.position, ps.pipeline_id, ps.synced_at,
                p.name as pipeline_name
         FROM pipeline_stages ps
         JOIN pipelines p ON p.id = ps.pipeline_id
         ORDER BY p.name, ps.position`
      )
      .all()

    res.json({ stages })
  })

  // ───── Users ─────
  router.get('/users', (_req, res) => {
    const users = db.prepare('SELECT * FROM users ORDER BY name').all()
    res.json({ users })
  })

  // ───── Opportunities (paginated, filterable, sortable) ─────
  router.get('/opportunities', (req, res) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50))
    const offset = (page - 1) * limit
    const search = (req.query.search as string) ?? ''
    const stage = (req.query.stage as string) ?? ''
    const status = (req.query.status as string) ?? ''
    const assignedTo = (req.query.assigned_to as string) ?? ''

    const allowedSortCols: Record<string, string> = {
      name: 'o.name',
      contact: 'c.name',
      stage: 'o.stage_name',
      status: 'o.status',
      assigned_to: 'u.name',
      value: 'o.monetary_value',
      created_at: 'o.created_at',
      synced_at: 'o.synced_at'
    }
    const sortParam = (req.query.sort as string) ?? 'name'
    const sortCol = allowedSortCols[sortParam] ?? 'o.name'
    const order = (req.query.order as string)?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC'

    const conditions: string[] = []
    const params: unknown[] = []

    if (search) {
      conditions.push('(o.name LIKE ? OR c.name LIKE ?)')
      params.push(`%${search}%`, `%${search}%`)
    }
    if (stage) {
      conditions.push('o.stage_name = ?')
      params.push(stage)
    }
    if (status) {
      conditions.push('o.status = ?')
      params.push(status)
    }
    if (assignedTo) {
      conditions.push('o.assigned_to = ?')
      params.push(assignedTo)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const countRow = db
      .prepare(
        `SELECT COUNT(*) as total FROM opportunities o
         LEFT JOIN contacts c ON c.id = o.contact_id
         LEFT JOIN users u ON u.id = o.assigned_to
         ${whereClause}`
      )
      .get(...params) as { total: number }

    const rows = db
      .prepare(
        `SELECT o.id, o.name, o.pipeline_id, o.stage_id, o.stage_name, o.status,
                o.contact_id, o.contact_name, o.contact_phone, o.contact_email,
                o.assigned_to, o.assigned_name, o.monetary_value, o.priority_score,
                o.source, o.lost_reason_id, o.lost_reason_name,
                o.followers, o.notes, o.tags, o.engagement_score,
                o.company_name, o.website, o.recurring_deal, o.city, o.address,
                o.closing_percent, o.reason, o.contact_owner,
                o.next_follow_up_date, o.reason_won, o.custom_fields,
                o.created_at, o.updated_at, o.synced_at, o.written_back_at,
                COALESCE(c.name, o.contact_name) as contact_name,
                c.temperature as contact_temperature,
                u.name as assigned_to_name
         FROM opportunities o
         LEFT JOIN contacts c ON c.id = o.contact_id
         LEFT JOIN users u ON u.id = o.assigned_to
         ${whereClause}
         ORDER BY ${sortCol} ${order}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)

    res.json({
      opportunities: rows,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.ceil(countRow.total / limit)
    })
  })

  // ───── Contacts (paginated, filterable, sortable) ─────
  router.get('/contacts', (req, res) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50))
    const offset = (page - 1) * limit
    const search = (req.query.search as string) ?? ''
    const temperature = (req.query.temperature as string) ?? ''
    const assignedTo = (req.query.assigned_to as string) ?? ''

    const allowedSortCols: Record<string, string> = {
      name: 'c.name',
      email: 'c.email',
      phone: 'c.phone',
      company: 'c.company',
      temperature: 'c.temperature',
      assigned_to: 'u.name',
      last_contacted_at: 'c.last_contacted_at',
      synced_at: 'c.synced_at'
    }
    const sortParam = (req.query.sort as string) ?? 'name'
    const sortCol = allowedSortCols[sortParam] ?? 'c.name'
    const order = (req.query.order as string)?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC'

    const conditions: string[] = []
    const params: unknown[] = []

    if (search) {
      conditions.push('(c.name LIKE ? OR c.email LIKE ? OR c.company LIKE ?)')
      params.push(`%${search}%`, `%${search}%`, `%${search}%`)
    }
    if (temperature) {
      conditions.push('c.temperature = ?')
      params.push(temperature)
    }
    if (assignedTo) {
      conditions.push('c.assigned_to = ?')
      params.push(assignedTo)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const countRow = db
      .prepare(
        `SELECT COUNT(*) as total FROM contacts c
         LEFT JOIN users u ON u.id = c.assigned_to
         ${whereClause}`
      )
      .get(...params) as { total: number }

    const rows = db
      .prepare(
        `SELECT c.id, c.name, c.first_name, c.last_name, c.email, c.phone,
                c.company, c.tags, c.assigned_to,
                c.date_of_birth, c.address, c.city, c.state, c.postal_code,
                c.country, c.source, c.website, c.custom_fields,
                c.last_contacted_at, c.days_since_contact,
                c.temperature, c.qualification, c.priority_score,
                c.synced_at, c.written_back_at,
                u.name as assigned_to_name
         FROM contacts c
         LEFT JOIN users u ON u.id = c.assigned_to
         ${whereClause}
         ORDER BY ${sortCol} ${order}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)

    res.json({
      contacts: rows,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.ceil(countRow.total / limit)
    })
  })

  // ───── Contact custom field keys (for column selector) ─────
  router.get('/contact-fields', (_req, res) => {
    // Scan custom_fields JSON across all contacts to discover all keys
    const rows = db
      .prepare(`SELECT custom_fields FROM contacts WHERE custom_fields IS NOT NULL AND custom_fields != '{}'`)
      .all() as { custom_fields: string }[]

    const keySet = new Set<string>()
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.custom_fields)
        for (const key of Object.keys(parsed)) {
          keySet.add(key)
        }
      } catch {
        // skip malformed JSON
      }
    }

    // Load friendly name mapping from engine_config (synced from GHL custom field definitions)
    const nameMapRow = db
      .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'custom_field_names'`)
      .get()
    let nameMap: Record<string, string> = {}
    if (nameMapRow?.value) {
      try { nameMap = JSON.parse(nameMapRow.value) } catch { /* ignore */ }
    }

    // Return fields with friendly names where available
    const fields = Array.from(keySet).sort().map((key) => ({
      key,
      name: nameMap[key] ?? null
    }))

    res.json({ fields })
  })

  // ───── Contact Messages ─────
  router.get('/contacts/:contactId/messages', (req, res) => {
    const { contactId } = req.params
    const page = Math.max(1, parseInt(req.query.page as string) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50))
    const offset = (page - 1) * limit
    const type = (req.query.type as string) ?? ''

    const conditions = ['contact_id = ?']
    const params: unknown[] = [contactId]

    if (type) {
      conditions.push('type = ?')
      params.push(type)
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`

    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM messages ${whereClause}`)
      .get(...params) as { total: number }

    const messages = db
      .prepare(
        `SELECT id, conversation_id, contact_id, type, direction, content_type, body, date_added, synced_at
         FROM messages ${whereClause}
         ORDER BY date_added DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)

    res.json({
      messages,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.ceil(countRow.total / limit)
    })
  })

  // ───── All Messages (global, paginated, filterable) ─────
  router.get('/messages', (req, res) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50))
    const offset = (page - 1) * limit
    const type = (req.query.type as string) ?? ''
    const direction = (req.query.direction as string) ?? ''
    const search = (req.query.search as string) ?? ''

    const conditions: string[] = []
    const params: unknown[] = []

    if (type) { conditions.push('m.type = ?'); params.push(type) }
    if (direction) { conditions.push('m.direction = ?'); params.push(direction) }
    if (search) {
      conditions.push('(c.name LIKE ? OR m.body LIKE ? OR c.phone LIKE ?)')
      params.push(`%${search}%`, `%${search}%`, `%${search}%`)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const countRow = db
      .prepare(
        `SELECT COUNT(*) as total FROM messages m
         LEFT JOIN contacts c ON c.id = m.contact_id
         ${whereClause}`
      )
      .get(...params) as { total: number }

    const messages = db
      .prepare(
        `SELECT m.id, m.conversation_id, m.contact_id, m.type, m.direction,
                m.content_type, m.body, m.date_added, m.synced_at,
                c.name as contact_name, c.phone as contact_phone, c.email as contact_email
         FROM messages m
         LEFT JOIN contacts c ON c.id = m.contact_id
         ${whereClause}
         ORDER BY m.date_added DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)

    res.json({
      messages,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.ceil(countRow.total / limit)
    })
  })

  // ───── Import Contacts (CSV with field mapping) ─────
  router.post('/import/contacts', (req, res) => {
    const { csv, mapping } = req.body as { csv: string; mapping?: Record<string, string> }
    if (!csv) { res.status(400).json({ error: 'Missing csv field' }); return }

    const { headers, rows } = parseCsv(csv)
    const errors: string[] = []
    let imported = 0
    let skipped = 0

    // Build reverse lookup: target field → csv column index
    // mapping is { csvHeader: targetField }
    const targetToIndex = new Map<string, number>()
    const customFieldIndices: { csvIndex: number; csvHeader: string }[] = []

    if (mapping && Object.keys(mapping).length > 0) {
      for (const [csvHeader, target] of Object.entries(mapping)) {
        const idx = headers.indexOf(csvHeader)
        if (idx === -1) continue
        if (target === '__custom') {
          customFieldIndices.push({ csvIndex: idx, csvHeader })
        } else if (target) {
          targetToIndex.set(target, idx)
        }
      }
    } else {
      // Fallback: use headers as-is (for backward compat)
      for (let i = 0; i < headers.length; i++) {
        targetToIndex.set(headers[i], i)
      }
    }

    const get = (row: string[], target: string): string | null => {
      const idx = targetToIndex.get(target)
      return idx !== undefined ? (row[idx] || null) : null
    }

    const upsert = db.prepare(
      `INSERT INTO contacts (id, name, first_name, last_name, email, phone, company, tags,
         assigned_to, date_of_birth, address, city, state, postal_code, country, source, website,
         custom_fields, temperature, qualification, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, first_name=excluded.first_name, last_name=excluded.last_name,
         email=excluded.email, phone=excluded.phone, company=excluded.company,
         tags=excluded.tags, assigned_to=excluded.assigned_to,
         date_of_birth=excluded.date_of_birth, address=excluded.address,
         city=excluded.city, state=excluded.state, postal_code=excluded.postal_code,
         country=excluded.country, source=excluded.source, website=excluded.website,
         custom_fields=excluded.custom_fields, temperature=excluded.temperature,
         qualification=excluded.qualification, synced_at=excluded.synced_at`
    )

    const tx = db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        try {
          const name = get(row, 'name') || [get(row, 'first_name'), get(row, 'last_name')].filter(Boolean).join(' ')
          if (!name) { skipped++; errors.push(`Row ${i + 2}: missing name`); continue }

          const customFields: Record<string, string> = {}
          for (const { csvIndex, csvHeader } of customFieldIndices) {
            if (row[csvIndex]) customFields[csvHeader] = row[csvIndex]
          }

          const id = get(row, 'id') || `import-${Date.now()}-${i}`
          const tagsRaw = get(row, 'tags')
          const tags = tagsRaw ? JSON.stringify(tagsRaw.split(';').map((t: string) => t.trim())) : '[]'

          upsert.run(
            id, name, get(row, 'first_name'), get(row, 'last_name'),
            get(row, 'email'), get(row, 'phone'), get(row, 'company'), tags,
            get(row, 'assigned_to'), get(row, 'date_of_birth'), get(row, 'address'),
            get(row, 'city'), get(row, 'state'), get(row, 'postal_code'),
            get(row, 'country'), get(row, 'source'), get(row, 'website'),
            JSON.stringify(customFields), get(row, 'temperature'), get(row, 'qualification')
          )
          imported++
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          errors.push(`Row ${i + 2}: ${msg}`)
          skipped++
        }
      }
    })
    tx()

    res.json({ imported, skipped, errors: errors.slice(0, 50) })
  })

  // ───── Pulse Sync Log (paginated, filterable) ─────
  router.get('/pulse-log', (req, res) => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50))
    const offset = (page - 1) * limit
    const status = (req.query.status as string) ?? ''
    const stage = (req.query.stage as string) ?? ''

    const conditions: string[] = []
    const params: unknown[] = []

    if (status) { conditions.push('pl.status = ?'); params.push(status) }
    if (stage) { conditions.push('pl.pulse_stage_name = ?'); params.push(stage) }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM pulse_sync_log pl ${whereClause}`)
      .get(...params) as { total: number }

    const rows = db
      .prepare(
        `SELECT pl.id, pl.source_opp_id, pl.source_pipeline_id, pl.pulse_opp_id,
                pl.pulse_stage_name, pl.reason, pl.mapped_at, pl.written_at, pl.last_synced_at,
                pl.status, pl.error,
                o.name as source_opp_name, o.stage_name as source_stage_name,
                o.monetary_value, o.status as opp_status,
                c.name as contact_name,
                p.name as source_pipeline_name
         FROM pulse_sync_log pl
         LEFT JOIN opportunities o ON o.id = pl.source_opp_id
         LEFT JOIN contacts c ON c.id = o.contact_id
         LEFT JOIN pipelines p ON p.id = pl.source_pipeline_id
         ${whereClause}
         ORDER BY pl.last_synced_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)

    res.json({
      logs: rows,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.ceil(countRow.total / limit)
    })
  })

  router.get('/pulse-log/stats', (_req, res) => {
    const byStatus = db
      .prepare(
        `SELECT status, COUNT(*) as count FROM pulse_sync_log GROUP BY status ORDER BY count DESC`
      )
      .all() as { status: string; count: number }[]

    const byStage = db
      .prepare(
        `SELECT pulse_stage_name as stage, COUNT(*) as count FROM pulse_sync_log GROUP BY pulse_stage_name ORDER BY count DESC`
      )
      .all() as { stage: string; count: number }[]

    const total = db
      .prepare<[], { c: number }>('SELECT COUNT(*) as c FROM pulse_sync_log')
      .get()!.c

    res.json({ total, byStatus, byStage })
  })

  // ───── Import Opportunities (CSV with field mapping) ─────
  router.post('/import/opportunities', (req, res) => {
    const { csv, mapping } = req.body as { csv: string; mapping?: Record<string, string> }
    if (!csv) { res.status(400).json({ error: 'Missing csv field' }); return }

    const { headers, rows } = parseCsv(csv)
    const errors: string[] = []
    let imported = 0
    let skipped = 0

    const targetToIndex = new Map<string, number>()
    const customFieldIndices: { csvIndex: number; csvHeader: string }[] = []

    if (mapping && Object.keys(mapping).length > 0) {
      for (const [csvHeader, target] of Object.entries(mapping)) {
        const idx = headers.indexOf(csvHeader)
        if (idx === -1) continue
        if (target === '__custom') {
          customFieldIndices.push({ csvIndex: idx, csvHeader })
        } else if (target && target !== '__skip') {
          targetToIndex.set(target, idx)
        }
      }
    } else {
      for (let i = 0; i < headers.length; i++) targetToIndex.set(headers[i], i)
    }

    const get = (row: string[], target: string): string | null => {
      const idx = targetToIndex.get(target)
      return idx !== undefined ? (row[idx] || null) : null
    }

    const upsert = db.prepare(
      `INSERT INTO opportunities (id, name, pipeline_id, stage_id, stage_name, status,
         contact_id, contact_name, contact_phone, contact_email,
         assigned_to, assigned_name, monetary_value,
         source, lost_reason_id, lost_reason_name, followers, notes, tags,
         engagement_score, company_name, website, recurring_deal, city, address,
         closing_percent, reason, contact_owner, next_follow_up_date, reason_won,
         priority_score, custom_fields,
         created_at, updated_at, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, pipeline_id=excluded.pipeline_id, stage_id=excluded.stage_id,
         stage_name=excluded.stage_name, status=excluded.status,
         contact_id=excluded.contact_id, contact_name=excluded.contact_name,
         contact_phone=excluded.contact_phone, contact_email=excluded.contact_email,
         assigned_to=excluded.assigned_to, assigned_name=excluded.assigned_name,
         monetary_value=excluded.monetary_value,
         source=excluded.source, lost_reason_id=excluded.lost_reason_id,
         lost_reason_name=excluded.lost_reason_name, followers=excluded.followers,
         notes=excluded.notes, tags=excluded.tags, engagement_score=excluded.engagement_score,
         company_name=excluded.company_name, website=excluded.website,
         recurring_deal=excluded.recurring_deal, city=excluded.city, address=excluded.address,
         closing_percent=excluded.closing_percent, reason=excluded.reason,
         contact_owner=excluded.contact_owner, next_follow_up_date=excluded.next_follow_up_date,
         reason_won=excluded.reason_won, priority_score=excluded.priority_score,
         custom_fields=excluded.custom_fields,
         updated_at=excluded.updated_at, synced_at=excluded.synced_at`
    )

    const parseNum = (val: string | null): number | null => {
      if (!val) return null
      const cleaned = val.replace(/[^0-9.\-]/g, '')
      const num = parseFloat(cleaned)
      return isNaN(num) ? null : num
    }

    const tx = db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        try {
          const name = get(row, 'name')
          if (!name) { skipped++; errors.push(`Row ${i + 2}: missing name`); continue }

          const id = get(row, 'id') || `import-${Date.now()}-${i}`

          const customFields: Record<string, string> = {}
          for (const { csvIndex, csvHeader } of customFieldIndices) {
            if (row[csvIndex]) customFields[csvHeader] = row[csvIndex]
          }

          const tagsRaw = get(row, 'tags')
          const tags = tagsRaw ? tagsRaw : null

          upsert.run(
            id, name,
            get(row, 'pipeline_id') ?? '', get(row, 'stage_id') ?? '',
            get(row, 'stage_name') ?? '', get(row, 'status') ?? 'open',
            get(row, 'contact_id'), get(row, 'contact_name'),
            get(row, 'contact_phone'), get(row, 'contact_email'),
            get(row, 'assigned_to'), get(row, 'assigned_name'),
            parseNum(get(row, 'monetary_value')),
            get(row, 'source'), get(row, 'lost_reason_id'), get(row, 'lost_reason_name'),
            get(row, 'followers'), get(row, 'notes'), tags,
            parseNum(get(row, 'engagement_score')),
            get(row, 'company_name'), get(row, 'website'), get(row, 'recurring_deal'),
            get(row, 'city'), get(row, 'address'),
            parseNum(get(row, 'closing_percent')),
            get(row, 'reason'), get(row, 'contact_owner'),
            get(row, 'next_follow_up_date'), get(row, 'reason_won'),
            parseNum(get(row, 'priority_score')),
            JSON.stringify(customFields),
            get(row, 'created_at') ?? new Date().toISOString(),
            get(row, 'updated_at') ?? new Date().toISOString()
          )
          imported++
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          errors.push(`Row ${i + 2}: ${msg}`)
          skipped++
        }
      }
    })
    tx()

    res.json({ imported, skipped, errors: errors.slice(0, 50) })
  })

  return router
}

/** Simple CSV parser — handles quoted fields with commas and newlines */
function parseCsv(csv: string): { headers: string[]; rows: string[][] } {
  const lines: string[][] = []
  let current: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        current.push(field.trim())
        field = ''
      } else if (ch === '\n' || (ch === '\r' && csv[i + 1] === '\n')) {
        current.push(field.trim())
        if (current.some((c) => c !== '')) lines.push(current)
        current = []
        field = ''
        if (ch === '\r') i++
      } else {
        field += ch
      }
    }
  }
  // Last field/row
  current.push(field.trim())
  if (current.some((c) => c !== '')) lines.push(current)

  if (lines.length === 0) return { headers: [], rows: [] }

  const headers = lines[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'))
  return { headers, rows: lines.slice(1) }
}
