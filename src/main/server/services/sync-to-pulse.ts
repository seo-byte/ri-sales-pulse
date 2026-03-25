import type Database from 'better-sqlite3'
import type { GHLClient, GHLPipelineStage } from './ghl-client'
import type { AppConfig } from '../lib/env'
import { mapToPulseStage, type PulseStage, type PulseMappingThresholds } from './pulse-mapper'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-to-pulse')

/** Build a display name for an opp. If the opp has no meaningful name, fall back to contact details. */
function resolveOppName(opp: {
  name: string
  contact_name: string | null
  contact_phone: string | null
  contact_website: string | null
}): string {
  const trimmed = opp.name?.trim()
  // Opps with names like " - ", "--", or empty are effectively unnamed
  if (trimmed && trimmed !== '-' && trimmed !== '--' && trimmed !== '- -' && !/^\s*-\s*$/.test(trimmed)) {
    return trimmed
  }
  // Build fallback: "{fullName} - {phone} - {website}"
  const parts = [opp.contact_name, opp.contact_phone, opp.contact_website].filter(Boolean)
  return parts.length > 0 ? parts.join(' - ') : trimmed || 'Unnamed Opportunity'
}

export interface PulseSyncResult {
  sourcePipelinesScanned: number
  sourceOppsProcessed: number
  created: number
  updated: number
  skipped: number
  errors: number
  dryRun: boolean
}

interface PulseSyncLogRow {
  source_opp_id: string
  pulse_opp_id: string | null
  pulse_stage_name: string
  status: string
}

/**
 * Sync opportunities from source pipelines into the Pulse pipeline.
 *
 * For each source opp:
 * 1. Apply hybrid mapping (stage baseline + recency demotion) to determine Pulse stage
 * 2. Check pulse_sync_log to see if we've already copied this opp
 * 3. If new → create in GHL Pulse pipeline (or log if dry run)
 * 4. If exists but stage changed → update in GHL (or log if dry run)
 * 5. Track everything in pulse_sync_log for dedup
 */
export async function syncToPulse(
  db: Database.Database,
  ghl: GHLClient,
  config: AppConfig
): Promise<PulseSyncResult> {
  const pulsePipelineId = config.GHL_PULSE_PIPELINE_ID
  const sourcePipelineIds = config.GHL_SOURCE_PIPELINE_IDS
  const dryRun = config.PULSE_DRY_RUN

  if (!pulsePipelineId) {
    log.warn('GHL_PULSE_PIPELINE_ID not configured, skipping Pulse sync')
    return {
      sourcePipelinesScanned: 0, sourceOppsProcessed: 0,
      created: 0, updated: 0, skipped: 0, errors: 0, dryRun
    }
  }

  if (sourcePipelineIds.length === 0) {
    log.warn('GHL_SOURCE_PIPELINE_IDS not configured, skipping Pulse sync')
    return {
      sourcePipelinesScanned: 0, sourceOppsProcessed: 0,
      created: 0, updated: 0, skipped: 0, errors: 0, dryRun
    }
  }

  log.info(`Pulse sync starting (dry_run=${dryRun}, sources=${sourcePipelineIds.length})`)

  // ── Load Pulse pipeline stage IDs from DB ──
  const pulseStages = db
    .prepare<[string], { id: string; name: string }>(
      `SELECT id, name FROM pipeline_stages WHERE pipeline_id = ?`
    )
    .all(pulsePipelineId)

  if (pulseStages.length === 0) {
    log.error('Pulse pipeline stages not found in DB. Run a pipeline sync first.')
    return {
      sourcePipelinesScanned: 0, sourceOppsProcessed: 0,
      created: 0, updated: 0, skipped: 0, errors: 0, dryRun
    }
  }

  const pulseStageMap = new Map<string, string>() // stage name → stage id
  for (const s of pulseStages) {
    pulseStageMap.set(s.name, s.id)
  }
  log.info(`Pulse stages loaded: ${pulseStages.map((s) => s.name).join(', ')}`)

  // ── Load existing Pulse pipeline opps from GHL to prevent duplicates ──
  const existingPulseOpps = new Map<string, string>() // contactId → pulseOppId
  log.info('Fetching existing Pulse pipeline opportunities from GHL...')
  try {
    for await (const page of ghl.paginateOpportunities(pulsePipelineId)) {
      for (const opp of page) {
        if (opp.contactId) {
          existingPulseOpps.set(opp.contactId, opp.id)
        }
      }
    }
    log.info(`Found ${existingPulseOpps.size} existing opps in Pulse pipeline`)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    log.warn(`Failed to fetch existing Pulse opps (will rely on sync log only): ${msg}`)
  }

  // ── Look up "Reason" custom field ID ──
  // Custom field name map is stored in engine_config as JSON: { fieldKey: friendlyName, fieldId: friendlyName }
  let reasonFieldId: string | null = null
  const nameMapRow = db
    .prepare<[], { value: string }>(`SELECT value FROM engine_config WHERE key = 'custom_field_names'`)
    .get()
  if (nameMapRow?.value) {
    try {
      const nameMap: Record<string, string> = JSON.parse(nameMapRow.value)
      // Find the field ID whose name is "Reason" (case-insensitive)
      for (const [id, name] of Object.entries(nameMap)) {
        if (name.toLowerCase() === 'reason') {
          reasonFieldId = id
          break
        }
      }
    } catch { /* ignore parse errors */ }
  }
  if (reasonFieldId) {
    log.info(`Reason custom field ID: ${reasonFieldId}`)
  } else {
    log.warn('Could not find "Reason" custom field — mapping reason will not be written to GHL')
  }

  // ── Mapping thresholds ──
  const thresholds: PulseMappingThresholds = {
    hotMax: config.TEMP_HOT_MAX,
    warmMax: config.TEMP_WARM_MAX,
    coldMax: config.TEMP_COLD_MAX
  }

  // ── Prepared statements ──
  const getExistingLog = db.prepare<[string], PulseSyncLogRow>(
    `SELECT source_opp_id, pulse_opp_id, pulse_stage_name, status FROM pulse_sync_log WHERE source_opp_id = ?`
  )

  const insertLog = db.prepare(
    `INSERT INTO pulse_sync_log (source_opp_id, source_pipeline_id, pulse_opp_id, pulse_stage_name, reason, status, written_at, last_synced_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
     ON CONFLICT(source_opp_id) DO UPDATE SET
       pulse_opp_id = COALESCE(excluded.pulse_opp_id, pulse_sync_log.pulse_opp_id),
       pulse_stage_name = excluded.pulse_stage_name,
       reason = excluded.reason,
       status = excluded.status,
       written_at = CASE WHEN excluded.status != pulse_sync_log.status THEN datetime('now') ELSE pulse_sync_log.written_at END,
       last_synced_at = datetime('now')`
  )

  const updateLogError = db.prepare(
    `UPDATE pulse_sync_log SET status = 'error', error = ?, last_synced_at = datetime('now') WHERE source_opp_id = ?`
  )

  // ── Look up default assignee (Leon Tan) ──
  const leonRow = db
    .prepare<[], { id: string }>(`SELECT id FROM users WHERE name LIKE '%Leon Tan%' LIMIT 1`)
    .get()
  const defaultAssigneeId = leonRow?.id ?? null
  if (defaultAssigneeId) {
    log.info(`Default assignee: Leon Tan (${defaultAssigneeId})`)
  } else {
    log.warn('Could not find Leon Tan in users table — unassigned opps will have no owner')
  }

  // ── Process each source pipeline ──
  let sourceOppsProcessed = 0
  let created = 0
  let updated = 0
  let skipped = 0
  let errors = 0

  for (const sourcePipelineId of sourcePipelineIds) {
    // Skip the Pulse pipeline itself
    if (sourcePipelineId === pulsePipelineId) continue

    log.info(`Scanning source pipeline ${sourcePipelineId}...`)

    // Load stage names for this source pipeline
    const sourceStages = db
      .prepare<[string], { id: string; name: string }>(
        `SELECT id, name FROM pipeline_stages WHERE pipeline_id = ?`
      )
      .all(sourcePipelineId)
    const sourceStageMap = new Map(sourceStages.map((s) => [s.id, s.name]))

    // Read opps from the local DB (already synced by sync-opportunities)
    const opps = db
      .prepare<[string], {
        id: string
        name: string
        pipeline_id: string
        stage_id: string
        stage_name: string
        status: string
        contact_id: string | null
        assigned_to: string | null
        monetary_value: number | null
        updated_at: string
        contact_name: string | null
        contact_phone: string | null
        contact_website: string | null
        contact_assigned_to: string | null
      }>(
        `SELECT o.id, o.name, o.pipeline_id, o.stage_id, o.stage_name, o.status,
                o.contact_id, o.assigned_to, o.monetary_value, o.updated_at,
                c.name as contact_name, c.phone as contact_phone, c.website as contact_website,
                c.assigned_to as contact_assigned_to
         FROM opportunities o
         LEFT JOIN contacts c ON c.id = o.contact_id
         WHERE o.pipeline_id = ?`
      )
      .all(sourcePipelineId)

    log.info(`  Found ${opps.length} opportunities in pipeline ${sourcePipelineId}`)

    for (const opp of opps) {
      sourceOppsProcessed++

      // Look up last contacted date and latest message from contacts table
      let lastContactedAt: string | null = null
      let isDnd = false
      if (opp.contact_id) {
        const contact = db
          .prepare<[string], { last_contacted_at: string | null }>(
            `SELECT last_contacted_at FROM contacts WHERE id = ?`
          )
          .get(opp.contact_id)
        lastContactedAt = contact?.last_contacted_at ?? null

        // Check if latest message is a DND opt-out
        const latestMsg = db
          .prepare<[string], { body: string | null }>(
            `SELECT body FROM messages WHERE contact_id = ? ORDER BY date_added DESC LIMIT 1`
          )
          .get(opp.contact_id)
        if (latestMsg?.body && latestMsg.body.toLowerCase().includes('dnd enabled by customer')) {
          isDnd = true
        }
      }

      // ── Apply hybrid mapping ──
      const stageName = opp.stage_name || sourceStageMap.get(opp.stage_id) || 'Unknown'
      const mapping = isDnd
        ? { stage: 'Opted Out' as const, reason: 'Latest message: DND enabled by customer' }
        : mapToPulseStage(
            {
              status: opp.status,
              stageName,
              updatedAt: opp.updated_at,
              lastContactedAt
            },
            thresholds
          )

      const pulseStageId = pulseStageMap.get(mapping.stage)
      if (!pulseStageId) {
        log.error(`Pulse stage "${mapping.stage}" not found in pipeline. Available: ${Array.from(pulseStageMap.keys()).join(', ')}`)
        errors++
        continue
      }

      // ── Resolve display name ──
      const displayName = resolveOppName(opp)

      // ── Build custom fields for reason ──
      const customFields = reasonFieldId
        ? [{ id: reasonFieldId, field_value: mapping.reason }]
        : undefined

      // ── Check if already synced ──
      const existing = getExistingLog.get(opp.id)

      if (existing?.pulse_opp_id && existing.pulse_stage_name === mapping.stage) {
        // Already synced and stage hasn't changed → skip
        skipped++
        continue
      }

      if (existing?.pulse_opp_id) {
        // Exists but stage changed → update
        log.info(`  Updating ${displayName}: ${existing.pulse_stage_name} → ${mapping.stage} (${mapping.reason})`)

        if (!dryRun) {
          try {
            await ghl.updateOpportunity(existing.pulse_opp_id, {
              stageId: pulseStageId,
              customFields
            })
            insertLog.run(opp.id, sourcePipelineId, existing.pulse_opp_id, mapping.stage, mapping.reason, 'synced')
            updated++
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            log.error(`  Failed to update ${displayName}: ${msg}`)
            updateLogError.run(msg, opp.id)
            errors++
          }
        } else {
          log.info(`  [DRY RUN] Would update ${existing.pulse_opp_id}: stage → ${mapping.stage}`)
          insertLog.run(opp.id, sourcePipelineId, existing.pulse_opp_id, mapping.stage, mapping.reason, 'dry_run')
          updated++
        }
      } else {
        // New opp → check if contact already has an opp in Pulse pipeline
        const existingPulseOppId = opp.contact_id ? existingPulseOpps.get(opp.contact_id) : null

        if (existingPulseOppId) {
          // Contact already has a Pulse opp — update it instead of creating a duplicate
          log.info(`  Contact already in Pulse (${existingPulseOppId}), updating stage → ${mapping.stage}`)

          if (!dryRun) {
            try {
              await ghl.updateOpportunity(existingPulseOppId, {
                stageId: pulseStageId,
                customFields
              })
              insertLog.run(opp.id, sourcePipelineId, existingPulseOppId, mapping.stage, mapping.reason, 'synced')
              updated++
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err)
              log.error(`  Failed to update existing Pulse opp ${existingPulseOppId}: ${msg}`)
              updateLogError.run(msg, opp.id)
              errors++
            }
          } else {
            log.info(`  [DRY RUN] Would update existing Pulse opp ${existingPulseOppId}: stage → ${mapping.stage}`)
            insertLog.run(opp.id, sourcePipelineId, existingPulseOppId, mapping.stage, mapping.reason, 'dry_run')
            updated++
          }
        } else {
          // Truly new → create in Pulse
          log.info(`  Creating ${displayName} → ${mapping.stage} (${mapping.reason})`)

          if (!dryRun) {
            try {
              const result = await ghl.createOpportunity({
                pipelineId: pulsePipelineId,
                stageId: pulseStageId,
                name: displayName,
                contactId: opp.contact_id ?? undefined,
                status: opp.status === 'won' ? 'won' : opp.status === 'lost' ? 'lost' : 'open',
                assignedTo: opp.assigned_to ?? opp.contact_assigned_to ?? defaultAssigneeId ?? undefined,
                monetaryValue: opp.monetary_value ?? undefined,
                customFields
              })
              // Track in the live lookup so subsequent source opps for the same contact don't duplicate
              if (opp.contact_id) existingPulseOpps.set(opp.contact_id, result.id)
              insertLog.run(opp.id, sourcePipelineId, result.id, mapping.stage, mapping.reason, 'synced')
              created++
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            log.error(`  Failed to create ${displayName}: ${msg}`)
            insertLog.run(opp.id, sourcePipelineId, null, mapping.stage, mapping.reason, 'error')
            updateLogError.run(msg, opp.id)
            errors++
          }
        } else {
          log.info(`  [DRY RUN] Would create in Pulse: "${displayName}" → ${mapping.stage}`)
          insertLog.run(opp.id, sourcePipelineId, null, mapping.stage, mapping.reason, 'dry_run')
          created++
        }
        }
      }
    }
  }

  log.info(
    `Pulse sync complete: ${sourceOppsProcessed} processed, ${created} created, ${updated} updated, ${skipped} unchanged, ${errors} errors (dry_run=${dryRun})`
  )

  return {
    sourcePipelinesScanned: sourcePipelineIds.filter((id) => id !== pulsePipelineId).length,
    sourceOppsProcessed,
    created,
    updated,
    skipped,
    errors,
    dryRun
  }
}
