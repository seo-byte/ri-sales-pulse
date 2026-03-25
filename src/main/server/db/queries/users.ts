import type Database from 'better-sqlite3'

export interface DBUser {
  id: string
  name: string
  email: string
  role: string
  is_active: number
  synced_at: string
}

export function upsertUser(
  db: Database.Database,
  user: { id: string; name: string; email: string; role: string; isActive: boolean }
): void {
  db.prepare(
    `INSERT INTO users (id, name, email, role, is_active, synced_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       email = excluded.email,
       role = excluded.role,
       is_active = excluded.is_active,
       synced_at = excluded.synced_at`
  ).run(user.id, user.name, user.email, user.role, user.isActive ? 1 : 0)
}

export function upsertUsers(
  db: Database.Database,
  users: { id: string; name: string; email: string; role: string; isActive: boolean }[]
): void {
  const tx = db.transaction(() => {
    for (const user of users) {
      upsertUser(db, user)
    }
  })
  tx()
}

export function getAllUsers(db: Database.Database): DBUser[] {
  return db.prepare<[], DBUser>('SELECT * FROM users ORDER BY name').all()
}

export function getActiveUsers(db: Database.Database): DBUser[] {
  return db.prepare<[], DBUser>('SELECT * FROM users WHERE is_active = 1 ORDER BY name').all()
}

export function getUserCount(db: Database.Database): number {
  return (db.prepare<[], { count: number }>('SELECT COUNT(*) as count FROM users').get())!.count
}
