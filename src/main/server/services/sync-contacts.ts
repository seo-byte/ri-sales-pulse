import type Database from 'better-sqlite3'
import type { GHLClient } from './ghl-client'
import { upsertContacts, type UpsertContactInput } from '../db/queries/contacts'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-contacts')

/** Capitalize first letter of each word, lowercase the rest. Leaves empty/null untouched. */
function titleCase(s: string | null | undefined): string | null {
  if (!s) return null
  // Skip if it looks intentionally formatted (e.g. "McDonald", "O'Brien") or is all-caps short acronym
  return s.replace(/\b([a-zA-Z])([a-zA-Z]*)\b/g, (_match, first: string, rest: string) => {
    // If already properly capitalized (first upper, rest has some lower), leave it
    if (first === first.toUpperCase() && rest !== rest.toUpperCase()) return first + rest
    // Otherwise title-case it
    return first.toUpperCase() + rest.toLowerCase()
  })
}

export interface ContactSyncResult {
  synced: number
  skipped: number
  total: number
}

export async function syncContacts(
  db: Database.Database,
  ghl: GHLClient
): Promise<ContactSyncResult> {
  log.info('Syncing all contacts (excluding clients)...')

  let synced = 0
  let skipped = 0
  let total = 0
  let batch: UpsertContactInput[] = []
  const BATCH_SIZE = 25

  for await (const page of ghl.paginateContacts(100)) {
    for (const contact of page) {
      total++

      // Exclude contacts tagged 'client'
      const tags = contact.tags ?? []
      if (tags.includes('client')) {
        skipped++
        continue
      }

      const firstName = titleCase(contact.firstName)
      const lastName = titleCase(contact.lastName)
      const rawName = contact.name ?? [firstName, lastName].filter(Boolean).join(' ') ?? 'Unknown'
      const fullName = titleCase(rawName) ?? rawName

      // Extract custom fields into a key→value map
      const customFields: Record<string, unknown> = {}
      if (Array.isArray(contact.customFields)) {
        for (const cf of contact.customFields) {
          const key = cf.key ?? cf.field_key ?? cf.id
          if (key) {
            customFields[key] = cf.value
          }
        }
      }

      batch.push({
        id: contact.id,
        name: fullName,
        firstName,
        lastName,
        email: contact.email ?? null,
        phone: contact.phone ?? null,
        company: contact.companyName ?? null,
        tags,
        assignedTo: contact.assignedTo ?? null,
        lastActivity: (contact.dateLastActivity ?? contact.lastActivity ?? null) as string | null,
        dateOfBirth: contact.dateOfBirth ?? null,
        address: contact.address1 ?? null,
        city: contact.city ?? null,
        state: contact.state ?? null,
        postalCode: contact.postalCode ?? null,
        country: contact.country ?? null,
        source: contact.source ?? null,
        website: contact.website ?? null,
        customFields
      })
      synced++

      if (batch.length >= BATCH_SIZE) {
        upsertContacts(db, batch)
        batch = []
      }
    }

    log.info(`Contact progress: ${total} fetched, ${synced} synced, ${skipped} skipped (client)`)
  }

  // Flush remaining
  if (batch.length > 0) {
    upsertContacts(db, batch)
  }

  log.info(`Contacts done: ${synced} synced, ${skipped} skipped (client), ${total} total from GHL`)
  return { synced, skipped, total }
}
