import type Database from 'better-sqlite3'

export function runMigration005(db: Database.Database): void {
  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 5) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        contact_id TEXT NOT NULL,
        type TEXT,
        direction TEXT,
        content_type TEXT,
        body TEXT,
        date_added DATETIME NOT NULL,
        raw_json TEXT,
        synced_at DATETIME DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_messages_contact ON messages(contact_id);
      CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
      CREATE INDEX IF NOT EXISTS idx_messages_date ON messages(date_added);
      CREATE INDEX IF NOT EXISTS idx_messages_contact_type ON messages(contact_id, type);
    `)

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '5', datetime('now'))`
    ).run()
  }
}
