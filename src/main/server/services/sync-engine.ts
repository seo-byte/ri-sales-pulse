import type Database from 'better-sqlite3'
import type { AppConfig } from '../lib/env'
import { GHLClient, GHLApiError } from './ghl-client'
import { syncPipelines, type PipelineSyncResult } from './sync-pipelines'
import { syncUsers, type UserSyncResult } from './sync-users'
import { syncOpportunities, type OpportunitySyncResult } from './sync-opportunities'
import { syncContacts, type ContactSyncResult } from './sync-contacts'
import { syncConversations, type ConversationSyncResult } from './sync-conversations'
import { syncToPulse, type PulseSyncResult } from './sync-to-pulse'
import { upsertConfig, getConfig } from '../db/queries/engine-config'
import { createLogger } from '../lib/logger'

const log = createLogger('sync-engine')

export type SyncTarget = 'contacts' | 'opportunities' | 'messages' | 'pipelines' | 'users' | 'pulse' | 'all'

export interface SyncResult {
  startedAt: string
  completedAt: string
  durationMs: number
  success: boolean
  error?: string
  target?: SyncTarget
  pipelines?: PipelineSyncResult
  users?: UserSyncResult
  opportunities?: OpportunitySyncResult
  contacts?: ContactSyncResult
  conversations?: ConversationSyncResult
  pulse?: PulseSyncResult
}

export interface SyncProgress {
  step: number
  totalSteps: number
  label: string
  percent: number
}

export interface EngineStatus {
  running: boolean
  syncing: boolean
  progress: SyncProgress | null
  lastSync: SyncResult | null
  nextSyncAt: string | null
  syncIntervalMs: number
}

export class SyncEngine {
  private db: Database.Database
  private ghl: GHLClient
  private config: AppConfig
  private syncing = false
  private intervalHandle: ReturnType<typeof setInterval> | null = null
  private lastSyncResult: SyncResult | null = null
  private currentProgress: SyncProgress | null = null
  private _syncIntervalMs: number

  constructor(db: Database.Database, ghl: GHLClient, config: AppConfig) {
    this.db = db
    this.ghl = ghl
    this.config = config
    this._syncIntervalMs = config.SYNC_INTERVAL_MS

    // Restore persisted pulse config (overrides .env defaults)
    const persistedDryRun = getConfig(db, 'pulse_dry_run')
    if (persistedDryRun !== null) this.config.PULSE_DRY_RUN = persistedDryRun === 'true'
    const persistedEnabled = getConfig(db, 'pulse_sync_enabled')
    if (persistedEnabled !== null) this.config.PULSE_SYNC_ENABLED = persistedEnabled === 'true'
  }

  private setProgress(step: number, totalSteps: number, label: string): void {
    this.currentProgress = {
      step,
      totalSteps,
      label,
      percent: Math.round((step / totalSteps) * 100)
    }
  }

  async start(): Promise<void> {
    if (this.intervalHandle) return
    log.info('Starting sync engine')

    // Run initial sync immediately
    this.runSync().catch((err) => log.error('Initial sync failed', err))

    // Schedule recurring syncs
    this.intervalHandle = setInterval(
      () => this.runSync(),
      this._syncIntervalMs
    )

    log.info(`Sync engine started, interval: ${this._syncIntervalMs}ms`)
  }

  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle)
      this.intervalHandle = null
    }
    log.info('Sync engine stopped')
  }

  setInterval(ms: number): void {
    this._syncIntervalMs = ms
    // Restart interval if currently running
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle)
      this.intervalHandle = setInterval(
        () => this.runSync(),
        this._syncIntervalMs
      )
    }
    log.info(`Sync interval changed to ${ms}ms`)
  }

  async runSync(target: SyncTarget = 'all'): Promise<SyncResult> {
    if (this.syncing) {
      log.warn('Sync already in progress, skipping')
      return this.lastSyncResult ?? {
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: 0,
        success: false,
        target,
        error: 'Sync already in progress'
      }
    }

    if (!this.config.GHL_API_KEY || !this.config.GHL_LOCATION_ID || !this.config.GHL_PIPELINE_ID) {
      const result: SyncResult = {
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: 0,
        success: false,
        target,
        error: 'Missing GHL configuration (API key, location ID, or pipeline ID)'
      }
      this.lastSyncResult = result
      return result
    }

    this.syncing = true
    this.currentProgress = null
    const startTime = Date.now()

    log.info(`Starting sync cycle (target: ${target})`)

    try {
      let pipelines: PipelineSyncResult | undefined
      let users: UserSyncResult | undefined
      let opportunities: OpportunitySyncResult | undefined
      let contacts: ContactSyncResult | undefined
      let conversations: ConversationSyncResult | undefined
      let pulse: PulseSyncResult | undefined

      if (target === 'all') {
        const pulseEnabled = this.config.PULSE_SYNC_ENABLED && !!this.config.GHL_PULSE_PIPELINE_ID
        const totalSteps = pulseEnabled ? 7 : 5

        this.setProgress(0, totalSteps, 'Syncing pipelines...')
        pipelines = await syncPipelines(this.db, this.ghl, this.config.GHL_PIPELINE_ID)
        const customFieldDefs = await this.ghl.getCustomFields()
        if (customFieldDefs.length > 0) {
          const nameMap: Record<string, string> = {}
          for (const cf of customFieldDefs) {
            if (cf.fieldKey) nameMap[cf.fieldKey] = cf.name
            nameMap[cf.id] = cf.name
          }
          upsertConfig(this.db, 'custom_field_names', JSON.stringify(nameMap))
        }
        this.setProgress(1, totalSteps, 'Syncing users...')
        users = await syncUsers(this.db, this.ghl)

        this.setProgress(2, totalSteps, 'Syncing opportunities...')
        opportunities = await syncOpportunities(this.db, this.ghl, this.config.GHL_PIPELINE_ID)

        // Sync source pipelines for Pulse (if configured)
        if (pulseEnabled && this.config.GHL_SOURCE_PIPELINE_IDS.length > 0) {
          this.setProgress(3, totalSteps, 'Syncing source pipeline opportunities...')
          for (const srcId of this.config.GHL_SOURCE_PIPELINE_IDS) {
            if (srcId !== this.config.GHL_PIPELINE_ID && srcId !== this.config.GHL_PULSE_PIPELINE_ID) {
              await syncOpportunities(this.db, this.ghl, srcId)
            }
          }
        }

        this.setProgress(pulseEnabled ? 4 : 3, totalSteps, 'Syncing contacts...')
        contacts = await syncContacts(this.db, this.ghl)

        this.setProgress(pulseEnabled ? 5 : 4, totalSteps, 'Syncing messages...')
        conversations = await syncConversations(this.db, this.ghl, this.config)

        // Pulse pipeline sync
        if (pulseEnabled) {
          this.setProgress(6, totalSteps, 'Syncing to Pulse pipeline...')
          pulse = await syncToPulse(this.db, this.ghl, this.config)
        }

        this.setProgress(totalSteps, totalSteps, 'Complete')
      } else if (target === 'contacts') {
        this.setProgress(0, 2, 'Syncing pipelines...')
        pipelines = await syncPipelines(this.db, this.ghl, this.config.GHL_PIPELINE_ID)
        this.setProgress(1, 2, 'Syncing contacts...')
        contacts = await syncContacts(this.db, this.ghl)
        this.setProgress(2, 2, 'Complete')
      } else if (target === 'opportunities') {
        this.setProgress(0, 2, 'Syncing pipelines...')
        pipelines = await syncPipelines(this.db, this.ghl, this.config.GHL_PIPELINE_ID)
        this.setProgress(1, 2, 'Syncing opportunities...')
        opportunities = await syncOpportunities(this.db, this.ghl, this.config.GHL_PIPELINE_ID)
        this.setProgress(2, 2, 'Complete')
      } else if (target === 'messages') {
        this.setProgress(0, 1, 'Syncing messages...')
        conversations = await syncConversations(this.db, this.ghl, this.config)
        this.setProgress(1, 1, 'Complete')
      } else if (target === 'pipelines') {
        this.setProgress(0, 1, 'Syncing pipelines...')
        pipelines = await syncPipelines(this.db, this.ghl, this.config.GHL_PIPELINE_ID)
        this.setProgress(1, 1, 'Complete')
      } else if (target === 'users') {
        this.setProgress(0, 1, 'Syncing users...')
        users = await syncUsers(this.db, this.ghl)
        this.setProgress(1, 1, 'Complete')
      } else if (target === 'pulse') {
        this.setProgress(0, 1, 'Syncing to Pulse pipeline...')
        pulse = await syncToPulse(this.db, this.ghl, this.config)
        this.setProgress(1, 1, 'Complete')
      }

      const result: SyncResult = {
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        success: true,
        target,
        pipelines, users, opportunities, contacts, conversations, pulse
      }

      this.lastSyncResult = result
      upsertConfig(this.db, 'last_sync_at', result.completedAt)
      upsertConfig(this.db, 'last_sync_result', JSON.stringify(result))

      log.info(`Sync (${target}) completed in ${result.durationMs}ms`)
      return result
    } catch (err) {
      let error: string
      if (err instanceof GHLApiError) {
        error = `GHL API ${err.status} on ${err.path}: ${err.body}`
        log.error(`Sync failed at GHL API call — status=${err.status} url=${err.path}`)
        log.error(`Response body: ${err.body}`)
      } else {
        error = err instanceof Error ? err.message : String(err)
        log.error('Sync failed', error)
      }

      const result: SyncResult = {
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        success: false,
        target,
        error
      }

      this.lastSyncResult = result
      upsertConfig(this.db, 'last_sync_result', JSON.stringify(result))
      return result
    } finally {
      this.syncing = false
      this.currentProgress = null
    }
  }

  // ── Pulse pipeline config ────────────────────────────────────────

  getPulseConfig(): {
    enabled: boolean
    dryRun: boolean
    pulsePipelineId: string
    sourcePipelineIds: string[]
  } {
    return {
      enabled: this.config.PULSE_SYNC_ENABLED,
      dryRun: this.config.PULSE_DRY_RUN,
      pulsePipelineId: this.config.GHL_PULSE_PIPELINE_ID,
      sourcePipelineIds: this.config.GHL_SOURCE_PIPELINE_IDS
    }
  }

  setPulseDryRun(dryRun: boolean): void {
    this.config.PULSE_DRY_RUN = dryRun
    upsertConfig(this.db, 'pulse_dry_run', String(dryRun))
    log.info(`Pulse dry run set to ${dryRun}`)
  }

  setPulseEnabled(enabled: boolean): void {
    this.config.PULSE_SYNC_ENABLED = enabled
    upsertConfig(this.db, 'pulse_sync_enabled', String(enabled))
    log.info(`Pulse sync ${enabled ? 'enabled' : 'disabled'}`)
  }

  getStatus(): EngineStatus {
    const nextSyncAt =
      this.lastSyncResult && this.intervalHandle
        ? new Date(
            new Date(this.lastSyncResult.completedAt).getTime() + this._syncIntervalMs
          ).toISOString()
        : null

    return {
      running: this.intervalHandle !== null,
      syncing: this.syncing,
      progress: this.currentProgress,
      lastSync: this.lastSyncResult,
      nextSyncAt,
      syncIntervalMs: this._syncIntervalMs
    }
  }
}
