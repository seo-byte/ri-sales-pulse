import { config } from 'dotenv'
import { resolve } from 'path'

export interface AppConfig {
  GHL_API_KEY: string
  GHL_LOCATION_ID: string
  GHL_PIPELINE_ID: string
  GHL_PULSE_PIPELINE_ID: string
  GHL_SOURCE_PIPELINE_IDS: string[]
  APP_PORT: number
  SYNC_INTERVAL_MS: number
  DB_PATH: string
  WRITE_BACK_ENABLED: boolean
  WRITE_BACK_THROTTLE_MS: number
  ANTHROPIC_API_KEY: string
  AI_BRIEF_MODE: 'rule_based' | 'claude_api'
  TEMP_HOT_MAX: number
  TEMP_WARM_MAX: number
  TEMP_COLD_MAX: number
  HIGH_VALUE_THRESHOLD: number
  HOT_UNTOUCHED_HOURS: number
  STALL_DAYS: number
  DAILY_DIGEST_ENABLED: boolean
  DAILY_DIGEST_TIME: string
  DAILY_DIGEST_RECIPIENTS: string
  MESSAGE_SYNC_SCOPE: 'opportunity_contacts' | 'all_contacts'
  MESSAGE_BACKFILL_DAYS: number
  PULSE_SYNC_ENABLED: boolean
  PULSE_DRY_RUN: boolean
}

export function loadEnv(): AppConfig {
  config({ path: resolve(process.cwd(), '.env') })

  return {
    GHL_API_KEY: process.env.GHL_API_KEY ?? '',
    GHL_LOCATION_ID: process.env.GHL_LOCATION_ID ?? '',
    GHL_PIPELINE_ID: process.env.GHL_PIPELINE_ID ?? '',
    GHL_PULSE_PIPELINE_ID: process.env.GHL_PULSE_PIPELINE_ID ?? '',
    GHL_SOURCE_PIPELINE_IDS: (process.env.GHL_SOURCE_PIPELINE_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    APP_PORT: parseInt(process.env.APP_PORT ?? '3001', 10),
    SYNC_INTERVAL_MS: parseInt(process.env.SYNC_INTERVAL_MS ?? '900000', 10),
    DB_PATH: process.env.DB_PATH ?? './data/restoration-inbound.db',
    WRITE_BACK_ENABLED: process.env.WRITE_BACK_ENABLED !== 'false',
    WRITE_BACK_THROTTLE_MS: parseInt(process.env.WRITE_BACK_THROTTLE_MS ?? '500', 10),
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? '',
    AI_BRIEF_MODE: (process.env.AI_BRIEF_MODE as AppConfig['AI_BRIEF_MODE']) ?? 'rule_based',
    TEMP_HOT_MAX: parseInt(process.env.TEMP_HOT_MAX ?? '7', 10),
    TEMP_WARM_MAX: parseInt(process.env.TEMP_WARM_MAX ?? '30', 10),
    TEMP_COLD_MAX: parseInt(process.env.TEMP_COLD_MAX ?? '90', 10),
    HIGH_VALUE_THRESHOLD: parseInt(process.env.HIGH_VALUE_THRESHOLD ?? '10000', 10),
    HOT_UNTOUCHED_HOURS: parseInt(process.env.HOT_UNTOUCHED_HOURS ?? '48', 10),
    STALL_DAYS: parseInt(process.env.STALL_DAYS ?? '7', 10),
    DAILY_DIGEST_ENABLED: process.env.DAILY_DIGEST_ENABLED !== 'false',
    DAILY_DIGEST_TIME: process.env.DAILY_DIGEST_TIME ?? '07:00',
    DAILY_DIGEST_RECIPIENTS: process.env.DAILY_DIGEST_RECIPIENTS ?? '',
    MESSAGE_SYNC_SCOPE: (process.env.MESSAGE_SYNC_SCOPE as AppConfig['MESSAGE_SYNC_SCOPE']) ?? 'opportunity_contacts',
    MESSAGE_BACKFILL_DAYS: parseInt(process.env.MESSAGE_BACKFILL_DAYS ?? '90', 10),
    PULSE_SYNC_ENABLED: process.env.PULSE_SYNC_ENABLED === 'true',
    PULSE_DRY_RUN: process.env.PULSE_DRY_RUN !== 'false'
  }
}
