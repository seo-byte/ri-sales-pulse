import type Database from 'better-sqlite3'

export function runMigrations(db: Database.Database): void {
  // Ensure engine_config exists first (stores schema version)
  db.exec(`
    CREATE TABLE IF NOT EXISTS engine_config (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT (datetime('now'))
    )
  `)

  const row = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'schema_version'`)
    .get()
  const version = parseInt(row?.value ?? '0', 10)

  if (version < 1) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS opportunities (
        id TEXT PRIMARY KEY,
        name TEXT,
        pipeline_id TEXT,
        stage_id TEXT,
        stage_name TEXT,
        status TEXT,
        contact_id TEXT,
        assigned_to TEXT,
        monetary_value REAL,
        priority_score INTEGER,
        created_at DATETIME,
        updated_at DATETIME,
        synced_at DATETIME,
        written_back_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        name TEXT,
        email TEXT,
        phone TEXT,
        company TEXT,
        tags TEXT,
        assigned_to TEXT,
        last_email_at DATETIME,
        last_sms_at DATETIME,
        last_call_at DATETIME,
        last_contacted_at DATETIME,
        days_since_contact INTEGER,
        temperature TEXT,
        qualification TEXT,
        priority_score INTEGER,
        ai_brief TEXT,
        ai_brief_generated_at DATETIME,
        suggested_next_action TEXT,
        synced_at DATETIME,
        written_back_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT,
        email TEXT,
        role TEXT,
        is_active BOOLEAN DEFAULT 1,
        synced_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS activity_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        contact_id TEXT,
        type TEXT,
        direction TEXT,
        timestamp DATETIME,
        summary TEXT,
        synced_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS reassignment_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        contact_id TEXT,
        opportunity_id TEXT,
        from_user_id TEXT,
        to_user_id TEXT,
        previous_stage TEXT,
        new_stage TEXT,
        previous_temperature TEXT,
        reassigned_by TEXT,
        reassigned_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS write_back_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT,
        entity_id TEXT,
        field TEXT,
        old_value TEXT,
        new_value TEXT,
        written_at DATETIME,
        success BOOLEAN,
        error TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_opportunities_pipeline ON opportunities(pipeline_id);
      CREATE INDEX IF NOT EXISTS idx_opportunities_contact ON opportunities(contact_id);
      CREATE INDEX IF NOT EXISTS idx_opportunities_assigned ON opportunities(assigned_to);
      CREATE INDEX IF NOT EXISTS idx_contacts_assigned ON contacts(assigned_to);
      CREATE INDEX IF NOT EXISTS idx_contacts_temperature ON contacts(temperature);
      CREATE INDEX IF NOT EXISTS idx_activity_contact ON activity_log(contact_id);
      CREATE INDEX IF NOT EXISTS idx_activity_timestamp ON activity_log(timestamp);
      CREATE INDEX IF NOT EXISTS idx_write_back_entity ON write_back_log(entity_type, entity_id);
    `)

    db.prepare(
      `INSERT OR REPLACE INTO engine_config (key, value, updated_at) VALUES ('schema_version', '1', datetime('now'))`
    ).run()
  }
}
