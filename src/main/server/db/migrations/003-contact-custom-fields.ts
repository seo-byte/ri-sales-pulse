import type Database from 'better-sqlite3'

export function runMigration003(db: Database.Database): void {
  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 3) {
    db.exec(`
      ALTER TABLE contacts ADD COLUMN custom_fields TEXT DEFAULT '{}';
      ALTER TABLE contacts ADD COLUMN first_name TEXT;
      ALTER TABLE contacts ADD COLUMN last_name TEXT;
      ALTER TABLE contacts ADD COLUMN date_of_birth TEXT;
      ALTER TABLE contacts ADD COLUMN address TEXT;
      ALTER TABLE contacts ADD COLUMN city TEXT;
      ALTER TABLE contacts ADD COLUMN state TEXT;
      ALTER TABLE contacts ADD COLUMN postal_code TEXT;
      ALTER TABLE contacts ADD COLUMN country TEXT;
      ALTER TABLE contacts ADD COLUMN source TEXT;
      ALTER TABLE contacts ADD COLUMN website TEXT;
    `)

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '3', datetime('now'))`
    ).run()
  }
}
