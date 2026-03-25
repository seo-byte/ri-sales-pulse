import type Database from 'better-sqlite3'
import type { GHLClient } from './ghl-client'
import type { AppConfig } from '../lib/env'
import {
  insertMessages,
  getLatestMessageDate,
  updateAllContactTimestamps,
  type InsertMessageInput
} from '../db/queries/messages'
import { getConfig } from '../db/queries/engine-config'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-conversations')

export interface ConversationSyncResult {
  contactsProcessed: number
  contactsSkipped: number
  contactsUpToDate: number
  conversationsFound: number
  messagesSynced: number
  errors: number
}

interface ContactRow {
  id: string
  last_contacted_at: string | null
  messages_synced_at: string | null
}

export async function syncConversations(
  db: Database.Database,
  ghl: GHLClient,
  config: AppConfig
): Promise<ConversationSyncResult> {
  const scope = getConfig(db, 'message_sync_scope') ?? config.MESSAGE_SYNC_SCOPE ?? 'opportunity_contacts'
  const backfillDays = config.MESSAGE_BACKFILL_DAYS ?? 90

  let contacts: ContactRow[]

  if (scope === 'all_contacts') {
    contacts = db
      .prepare<[], ContactRow>('SELECT id, last_contacted_at, messages_synced_at FROM contacts')
      .all()
    log.info(`Message sync scope: ALL ${contacts.length} contacts`)
  } else {
    contacts = db
      .prepare<[], ContactRow>(
        `SELECT c.id, c.last_contacted_at, c.messages_synced_at
         FROM contacts c
         INNER JOIN opportunities o ON o.contact_id = c.id
         GROUP BY c.id`
      )
      .all()
    log.info(`Message sync scope: ${contacts.length} opportunity contacts`)
  }

  let contactsProcessed = 0
  let contactsSkipped = 0
  let contactsUpToDate = 0
  let conversationsFound = 0
  let messagesSynced = 0
  let errors = 0

  const backfillCutoff = new Date(Date.now() - backfillDays * 24 * 60 * 60 * 1000).toISOString()

  const stampMessagesSynced = db.prepare(
    `UPDATE contacts SET messages_synced_at = datetime('now') WHERE id = ?`
  )

  for (let i = 0; i < contacts.length; i++) {
    const contact = contacts[i]

    // Skip contacts where messages were already synced AND no new activity since last sync
    if (contact.messages_synced_at) {
      const syncedAt = new Date(contact.messages_synced_at).getTime()
      const lastActivity = contact.last_contacted_at
        ? new Date(contact.last_contacted_at).getTime()
        : 0

      // If last activity is older than our last message sync, this contact is up to date
      if (lastActivity > 0 && lastActivity < syncedAt) {
        contactsUpToDate++
        continue
      }

      // If no activity timestamp and we synced within the last hour, skip
      if (!lastActivity && (Date.now() - syncedAt) < 3600000) {
        contactsUpToDate++
        continue
      }
    }

    try {
      const conversations = await ghl.searchConversations(contact.id)

      if (!conversations || conversations.length === 0) {
        // No conversations — stamp so we don't re-check every cycle
        stampMessagesSynced.run(contact.id)
        contactsSkipped++
        continue
      }

      conversationsFound += conversations.length
      contactsProcessed++
      let contactMessageCount = 0

      for (const conv of conversations) {
        const latestStored = getLatestMessageDate(db, contact.id)
        const stopBefore = latestStored ?? backfillCutoff

        let batch: InsertMessageInput[] = []

        for await (const messagePage of ghl.paginateConversationMessages(conv.id, stopBefore)) {
          for (const msg of messagePage) {
            batch.push({
              id: msg.id,
              conversationId: msg.conversationId ?? conv.id,
              contactId: msg.contactId ?? contact.id,
              type: msg.type ?? null,
              direction: msg.direction ?? null,
              contentType: msg.contentType ?? null,
              body: msg.body ?? null,
              dateAdded: msg.dateAdded,
              rawJson: JSON.stringify(msg)
            })
          }

          if (batch.length >= 50) {
            insertMessages(db, batch)
            contactMessageCount += batch.length
            batch = []
          }
        }

        if (batch.length > 0) {
          insertMessages(db, batch)
          contactMessageCount += batch.length
        }
      }

      messagesSynced += contactMessageCount

      // Stamp this contact as synced
      stampMessagesSynced.run(contact.id)
    } catch (err) {
      errors++
      if (errors <= 10) {
        const msg = err instanceof Error ? err.message : String(err)
        log.warn(`Failed to sync conversations for contact ${contact.id}: ${msg}`)
      }
    }

    if ((i + 1) % 25 === 0 || i === contacts.length - 1) {
      log.info(
        `Conversation progress: ${i + 1}/${contacts.length} contacts ` +
        `(${contactsUpToDate} up-to-date, ${contactsProcessed} processed, ${messagesSynced} messages, ${errors} errors)`
      )
    }
  }

  if (messagesSynced > 0 || contactsProcessed > 0) {
    log.info('Updating contact timestamps from message data...')
    updateAllContactTimestamps(db)
  }

  log.info(
    `Conversations done: ${contactsProcessed} processed, ${contactsUpToDate} up-to-date, ` +
    `${contactsSkipped} no conversations, ${conversationsFound} conversations, ${messagesSynced} messages, ${errors} errors`
  )

  return { contactsProcessed, contactsSkipped, contactsUpToDate, conversationsFound, messagesSynced, errors }
}
