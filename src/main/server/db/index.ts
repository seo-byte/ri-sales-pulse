import Database from 'better-sqlite3'
import { mkdirSync } from 'fs'
import { dirname } from 'path'
import { runMigrations } from './migrations/001-initial-schema'
import { runMigration002 } from './migrations/002-pipelines-tables'
import { runMigration003 } from './migrations/003-contact-custom-fields'
import { runMigration004 } from './migrations/004-opportunity-extra-fields'
import { runMigration005 } from './migrations/005-messages-table'
import { runMigration006 } from './migrations/006-messages-synced-at'
import { runMigration007 } from './migrations/007-pulse-sync-log'
import { runMigration008 } from './migrations/008-pulse-log-reason'
import { createLogger } from '../lib/logger'

const log = createLogger('database')

export function initDatabase(dbPath: string): Database.Database {
  mkdirSync(dirname(dbPath), { recursive: true })

  log.info(`Opening database at ${dbPath}`)
  const db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')

  runMigrations(db)
  runMigration002(db)
  runMigration003(db)
  runMigration004(db)
  runMigration005(db)
  runMigration006(db)
  runMigration007(db)
  runMigration008(db)
  log.info('Database initialized and migrations applied')

  return db
}
