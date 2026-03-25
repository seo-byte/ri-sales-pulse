import type Database from 'better-sqlite3'

export interface DBContact {
  id: string
  name: string
  first_name: string | null
  last_name: string | null
  email: string | null
  phone: string | null
  company: string | null
  tags: string | null
  assigned_to: string | null
  date_of_birth: string | null
  address: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  country: string | null
  source: string | null
  website: string | null
  custom_fields: string | null
  last_email_at: string | null
  last_sms_at: string | null
  last_call_at: string | null
  last_contacted_at: string | null
  days_since_contact: number | null
  temperature: string | null
  qualification: string | null
  priority_score: number | null
  ai_brief: string | null
  ai_brief_generated_at: string | null
  suggested_next_action: string | null
  synced_at: string
  written_back_at: string | null
}

export interface UpsertContactInput {
  id: string
  name: string
  firstName: string | null
  lastName: string | null
  email: string | null
  phone: string | null
  company: string | null
  tags: string[]
  assignedTo: string | null
  dateOfBirth: string | null
  address: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  country: string | null
  source: string | null
  website: string | null
  customFields: Record<string, unknown>
  lastActivity: string | null
}

export function upsertContact(db: Database.Database, contact: UpsertContactInput): void {
  // Compute days_since_contact from lastActivity
  let daysSinceContact: number | null = null
  if (contact.lastActivity) {
    const diff = Date.now() - new Date(contact.lastActivity).getTime()
    daysSinceContact = Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)))
  }

  db.prepare(
    `INSERT INTO contacts (id, name, first_name, last_name, email, phone, company, tags,
       assigned_to, date_of_birth, address, city, state, postal_code, country, source, website,
       custom_fields, last_contacted_at, days_since_contact, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       first_name = excluded.first_name,
       last_name = excluded.last_name,
       email = excluded.email,
       phone = excluded.phone,
       company = excluded.company,
       tags = excluded.tags,
       assigned_to = excluded.assigned_to,
       date_of_birth = excluded.date_of_birth,
       address = excluded.address,
       city = excluded.city,
       state = excluded.state,
       postal_code = excluded.postal_code,
       country = excluded.country,
       source = excluded.source,
       website = excluded.website,
       custom_fields = excluded.custom_fields,
       last_contacted_at = COALESCE(excluded.last_contacted_at, last_contacted_at),
       days_since_contact = COALESCE(excluded.days_since_contact, days_since_contact),
       synced_at = excluded.synced_at`
  ).run(
    contact.id,
    contact.name,
    contact.firstName,
    contact.lastName,
    contact.email,
    contact.phone,
    contact.company,
    JSON.stringify(contact.tags),
    contact.assignedTo,
    contact.dateOfBirth,
    contact.address,
    contact.city,
    contact.state,
    contact.postalCode,
    contact.country,
    contact.source,
    contact.website,
    JSON.stringify(contact.customFields),
    contact.lastActivity,
    daysSinceContact
  )
}

export function upsertContacts(db: Database.Database, contacts: UpsertContactInput[]): void {
  const tx = db.transaction(() => {
    for (const contact of contacts) {
      upsertContact(db, contact)
    }
  })
  tx()
}

export function getContactCount(db: Database.Database): number {
  return (
    db.prepare<[], { count: number }>('SELECT COUNT(*) as count FROM contacts').get()
  )!.count
}
