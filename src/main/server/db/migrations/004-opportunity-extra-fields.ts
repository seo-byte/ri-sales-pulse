import type Database from 'better-sqlite3'

export function runMigration004(db: Database.Database): void {
  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 4) {
    db.exec(`
      ALTER TABLE opportunities ADD COLUMN contact_name TEXT;
      ALTER TABLE opportunities ADD COLUMN contact_phone TEXT;
      ALTER TABLE opportunities ADD COLUMN contact_email TEXT;
      ALTER TABLE opportunities ADD COLUMN source TEXT;
      ALTER TABLE opportunities ADD COLUMN assigned_name TEXT;
      ALTER TABLE opportunities ADD COLUMN lost_reason_id TEXT;
      ALTER TABLE opportunities ADD COLUMN lost_reason_name TEXT;
      ALTER TABLE opportunities ADD COLUMN followers TEXT;
      ALTER TABLE opportunities ADD COLUMN notes TEXT;
      ALTER TABLE opportunities ADD COLUMN tags TEXT;
      ALTER TABLE opportunities ADD COLUMN engagement_score REAL;
      ALTER TABLE opportunities ADD COLUMN company_name TEXT;
      ALTER TABLE opportunities ADD COLUMN website TEXT;
      ALTER TABLE opportunities ADD COLUMN recurring_deal TEXT;
      ALTER TABLE opportunities ADD COLUMN city TEXT;
      ALTER TABLE opportunities ADD COLUMN address TEXT;
      ALTER TABLE opportunities ADD COLUMN closing_percent REAL;
      ALTER TABLE opportunities ADD COLUMN reason TEXT;
      ALTER TABLE opportunities ADD COLUMN contact_owner TEXT;
      ALTER TABLE opportunities ADD COLUMN next_follow_up_date TEXT;
      ALTER TABLE opportunities ADD COLUMN reason_won TEXT;
      ALTER TABLE opportunities ADD COLUMN custom_fields TEXT DEFAULT '{}';
    `)

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '4', datetime('now'))`
    ).run()
  }
}
