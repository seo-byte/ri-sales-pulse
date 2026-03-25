import type Database from 'better-sqlite3'
import type { GHLClient } from './ghl-client'
import { upsertUsers } from '../db/queries/users'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-users')

export interface UserSyncResult {
  synced: number
}

export async function syncUsers(
  db: Database.Database,
  ghl: GHLClient
): Promise<UserSyncResult> {
  log.info('Syncing users...')

  const ghlUsers = await ghl.getUsers()

  const mapped = ghlUsers.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role ?? 'user',
    isActive: true
  }))

  upsertUsers(db, mapped)

  log.info(`Users synced: ${mapped.length}`)
  return { synced: mapped.length }
}
