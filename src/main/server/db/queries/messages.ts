import type Database from 'better-sqlite3'

export interface DBMessage {
  id: string
  conversation_id: string
  contact_id: string
  type: string | null
  direction: string | null
  content_type: string | null
  body: string | null
  date_added: string
  raw_json: string | null
  synced_at: string
}

export interface InsertMessageInput {
  id: string
  conversationId: string
  contactId: string
  type: string | null
  direction: string | null
  contentType: string | null
  body: string | null
  dateAdded: string
  rawJson: string
}

export function insertMessages(db: Database.Database, messages: InsertMessageInput[]): void {
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO messages (id, conversation_id, contact_id, type, direction, content_type, body, date_added, raw_json, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  )
  const tx = db.transaction(() => {
    for (const m of messages) {
      stmt.run(m.id, m.conversationId, m.contactId, m.type, m.direction, m.contentType, m.body, m.dateAdded, m.rawJson)
    }
  })
  tx()
}

export function getLatestMessageDate(db: Database.Database, contactId: string): string | null {
  const row = db
    .prepare<[string], { latest: string | null }>(
      `SELECT MAX(date_added) as latest FROM messages WHERE contact_id = ?`
    )
    .get(contactId)
  return row?.latest ?? null
}

export function getMessagesByContact(
  db: Database.Database,
  contactId: string,
  opts?: { page?: number; limit?: number; type?: string }
): DBMessage[] {
  const page = opts?.page ?? 1
  const limit = Math.min(100, opts?.limit ?? 50)
  const offset = (page - 1) * limit

  if (opts?.type) {
    return db
      .prepare<[string, string, number, number], DBMessage>(
        `SELECT * FROM messages WHERE contact_id = ? AND type = ? ORDER BY date_added DESC LIMIT ? OFFSET ?`
      )
      .all(contactId, opts.type, limit, offset)
  }

  return db
    .prepare<[string, number, number], DBMessage>(
      `SELECT * FROM messages WHERE contact_id = ? ORDER BY date_added DESC LIMIT ? OFFSET ?`
    )
    .all(contactId, limit, offset)
}

export function getMessageCount(db: Database.Database, contactId: string, type?: string): number {
  if (type) {
    return (
      db
        .prepare<[string, string], { count: number }>(
          `SELECT COUNT(*) as count FROM messages WHERE contact_id = ? AND type = ?`
        )
        .get(contactId, type)
    )!.count
  }
  return (
    db
      .prepare<[string], { count: number }>(
        `SELECT COUNT(*) as count FROM messages WHERE contact_id = ?`
      )
      .get(contactId)
  )!.count
}

export function getTotalMessageCount(db: Database.Database): number {
  return (
    db.prepare<[], { count: number }>('SELECT COUNT(*) as count FROM messages').get()
  )!.count
}

export function updateAllContactTimestamps(db: Database.Database): void {
  db.exec(`
    UPDATE contacts SET
      last_email_at = (SELECT MAX(date_added) FROM messages WHERE messages.contact_id = contacts.id AND messages.type IN ('TYPE_EMAIL', 'EMAIL')),
      last_sms_at = (SELECT MAX(date_added) FROM messages WHERE messages.contact_id = contacts.id AND messages.type IN ('TYPE_SMS', 'SMS')),
      last_call_at = (SELECT MAX(date_added) FROM messages WHERE messages.contact_id = contacts.id AND messages.type IN ('TYPE_CALL', 'CALL')),
      last_contacted_at = (SELECT MAX(date_added) FROM messages WHERE messages.contact_id = contacts.id),
      days_since_contact = CAST(julianday('now') - julianday((SELECT MAX(date_added) FROM messages WHERE messages.contact_id = contacts.id)) AS INTEGER)
    WHERE id IN (SELECT DISTINCT contact_id FROM messages)
  `)
}
