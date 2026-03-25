import type Database from 'better-sqlite3'
import type { GHLClient, GHLPipelineStage } from './ghl-client'
import { upsertOpportunities } from '../db/queries/opportunities'
import { getConfigJSON } from '../db/queries/engine-config'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-opportunities')

export interface OpportunitySyncResult {
  synced: number
  contactIds: string[]
}

export async function syncOpportunities(
  db: Database.Database,
  ghl: GHLClient,
  pipelineId: string
): Promise<OpportunitySyncResult> {
  log.info('Syncing opportunities...')

  // Load stage name lookup from synced pipeline
  const stages = getConfigJSON<GHLPipelineStage[]>(db, 'pipeline_stages') ?? []
  const stageMap = new Map(stages.map((s) => [s.id, s.name]))

  const contactIds = new Set<string>()
  let synced = 0

  for await (const batch of ghl.paginateOpportunities(pipelineId)) {
    const mapped = batch.map((opp) => ({
      id: opp.id,
      name: opp.name,
      pipelineId: opp.pipelineId,
      stageId: opp.pipelineStageId,
      stageName: stageMap.get(opp.pipelineStageId) ?? '',
      status: opp.status,
      contactId: opp.contactId ?? null,
      assignedTo: opp.assignedTo ?? null,
      monetaryValue: opp.monetaryValue ?? null,
      createdAt: opp.createdAt,
      updatedAt: opp.updatedAt
    }))

    upsertOpportunities(db, mapped)

    for (const opp of batch) {
      if (opp.contactId) contactIds.add(opp.contactId)
    }
    synced += batch.length

    log.debug(`Synced batch of ${batch.length} opportunities (total: ${synced})`)
  }

  log.info(`Opportunities synced: ${synced}, unique contacts: ${contactIds.size}`)
  return { synced, contactIds: Array.from(contactIds) }
}
