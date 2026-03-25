import type Database from 'better-sqlite3'

export function runMigration007(db: Database.Database): void {
  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 7) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS pulse_sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_opp_id TEXT NOT NULL,
        source_pipeline_id TEXT NOT NULL,
        pulse_opp_id TEXT,
        pulse_stage_name TEXT NOT NULL,
        mapped_at DATETIME DEFAULT (datetime('now')),
        written_at DATETIME,
        last_synced_at DATETIME,
        status TEXT NOT NULL DEFAULT 'pending',
        error TEXT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_pulse_sync_source
        ON pulse_sync_log(source_opp_id);

      CREATE INDEX IF NOT EXISTS idx_pulse_sync_status
        ON pulse_sync_log(status);
    `)

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '7', datetime('now'))`
    ).run()
  }
}
