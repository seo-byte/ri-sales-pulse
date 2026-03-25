import type Database from 'better-sqlite3'

export interface DBOpportunity {
  id: string
  name: string
  pipeline_id: string
  stage_id: string
  stage_name: string
  status: string
  contact_id: string | null
  assigned_to: string | null
  monetary_value: number | null
  priority_score: number | null
  created_at: string
  updated_at: string
  synced_at: string
  written_back_at: string | null
}

export interface UpsertOpportunityInput {
  id: string
  name: string
  pipelineId: string
  stageId: string
  stageName: string
  status: string
  contactId: string | null
  assignedTo: string | null
  monetaryValue: number | null
  createdAt: string
  updatedAt: string
}

export function upsertOpportunity(db: Database.Database, opp: UpsertOpportunityInput): void {
  db.prepare(
    `INSERT INTO opportunities (id, name, pipeline_id, stage_id, stage_name, status,
       contact_id, assigned_to, monetary_value, created_at, updated_at, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       pipeline_id = excluded.pipeline_id,
       stage_id = excluded.stage_id,
       stage_name = excluded.stage_name,
       status = excluded.status,
       contact_id = excluded.contact_id,
       assigned_to = excluded.assigned_to,
       monetary_value = excluded.monetary_value,
       updated_at = excluded.updated_at,
       synced_at = excluded.synced_at`
  ).run(
    opp.id,
    opp.name,
    opp.pipelineId,
    opp.stageId,
    opp.stageName,
    opp.status,
    opp.contactId,
    opp.assignedTo,
    opp.monetaryValue,
    opp.createdAt,
    opp.updatedAt
  )
}

export function upsertOpportunities(
  db: Database.Database,
  opps: UpsertOpportunityInput[]
): void {
  const tx = db.transaction(() => {
    for (const opp of opps) {
      upsertOpportunity(db, opp)
    }
  })
  tx()
}

export function getOpportunityCount(db: Database.Database): number {
  return (
    db.prepare<[], { count: number }>('SELECT COUNT(*) as count FROM opportunities').get()
  )!.count
}

export function getTotalPipelineValue(db: Database.Database): number {
  return (
    db
      .prepare<[], { total: number | null }>(
        `SELECT SUM(monetary_value) as total FROM opportunities WHERE status = 'open'`
      )
      .get()
  )?.total ?? 0
}
