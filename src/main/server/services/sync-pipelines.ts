import type Database from 'better-sqlite3'
import type { GHLClient } from './ghl-client'
import { upsertConfig } from '../db/queries/engine-config'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-pipelines')

export interface PipelineSyncResult {
  pipelineName: string
  stageCount: number
  totalPipelines: number
}

export async function syncPipelines(
  db: Database.Database,
  ghl: GHLClient,
  targetPipelineId: string
): Promise<PipelineSyncResult> {
  log.info('Syncing pipelines...')

  const pipelines = await ghl.getPipelines()

  const target = pipelines.find((p) => p.id === targetPipelineId)
  if (!target) {
    throw new Error(
      `Target pipeline ${targetPipelineId} not found. Available: ${pipelines.map((p) => `${p.name} (${p.id})`).join(', ')}`
    )
  }

  // Store all pipelines and stages into dedicated tables
  const upsertPipeline = db.prepare(
    `INSERT INTO pipelines (id, name, synced_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, synced_at = excluded.synced_at`
  )
  const upsertStage = db.prepare(
    `INSERT INTO pipeline_stages (id, pipeline_id, name, position, synced_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       pipeline_id = excluded.pipeline_id,
       name = excluded.name,
       position = excluded.position,
       synced_at = excluded.synced_at`
  )

  const tx = db.transaction(() => {
    for (const pipeline of pipelines) {
      upsertPipeline.run(pipeline.id, pipeline.name)
      for (const stage of pipeline.stages) {
        upsertStage.run(stage.id, pipeline.id, stage.name, stage.position)
      }
    }
  })
  tx()

  // Keep engine_config entries for backward compatibility with compute engine
  upsertConfig(db, 'target_pipeline', JSON.stringify(target))
  upsertConfig(db, 'pipeline_stages', JSON.stringify(target.stages))

  log.info(
    `Pipelines synced: ${pipelines.length} pipelines, target "${target.name}" with ${target.stages.length} stages`
  )

  return {
    pipelineName: target.name,
    stageCount: target.stages.length,
    totalPipelines: pipelines.length
  }
}
