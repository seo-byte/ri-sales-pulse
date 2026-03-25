import type Database from 'better-sqlite3'

export function getConfig(db: Database.Database, key: string): string | null {
  const row = db
    .prepare<[string], { value: string }>(`SELECT value FROM engine_config WHERE key = ?`)
    .get(key)
  return row?.value ?? null
}

export function getConfigJSON<T>(db: Database.Database, key: string): T | null {
  const value = getConfig(db, key)
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

export function upsertConfig(db: Database.Database, key: string, value: string): void {
  db.prepare(
    `INSERT INTO engine_config (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value)
}
