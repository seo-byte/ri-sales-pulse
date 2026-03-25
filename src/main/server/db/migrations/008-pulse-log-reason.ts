import type Database from 'better-sqlite3'

export function runMigration008(db: Database.Database): void {
  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 8) {
    // Add reason column to pulse_sync_log
    const cols = db.pragma('table_info(pulse_sync_log)') as { name: string }[]
    if (!cols.some((c) => c.name === 'reason')) {
      db.exec(`ALTER TABLE pulse_sync_log ADD COLUMN reason TEXT`)
    }

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '8', datetime('now'))`
    ).run()
  }
}
