import type Database from 'better-sqlite3'

export function runMigration006(db: Database.Database): void {
  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 6) {
    db.exec(`
      ALTER TABLE contacts ADD COLUMN messages_synced_at DATETIME;
    `)

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '6', datetime('now'))`
    ).run()
  }
}
