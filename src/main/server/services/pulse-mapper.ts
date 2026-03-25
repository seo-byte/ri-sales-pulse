import { createLogger } from '../lib/logger'

const log = createLogger('pulse-mapper')

/**
 * Pulse Pipeline Stages (temperature-based)
 *
 * The Pulse pipeline sorts opportunities by engagement temperature
 * rather than funnel position. This mapper takes a source stage name,
 * opp status, and recency data to determine the correct Pulse stage.
 */

export type PulseStage = 'Cold Lead' | 'Warm Lead' | 'Hot Lead' | 'Opted Out' | 'Sold'

// ── Layer 1: Status overrides (absolute) ────────────────────────────

const WON_STAGE_PATTERNS = [
  'closed won', 'sold', 'client roi achieved', 'client goal achieved', 'approved'
]

const LOST_STAGE_PATTERNS = [
  'closed lost', 'bad lead', 'disqualified', 'failed bant', 'client cancelled',
  'opted out', 'not approved'
]

// ── Layer 2: Stage-to-baseline temperature mapping ──────────────────

/** Stages that indicate cold / new / low engagement leads */
const COLD_LEAD_PATTERNS = [
  // New / untouched
  'new lead', 'initial inquiry', 'interested in intro call', 'not started',
  'quarterly mailing list', 'open',
  // Low engagement
  'contact attempted', 'attempting contact', 'contacted lead', 'pending contact',
  'contacted in the last', 'not contacted', 'need ein', 'need website',
  'long term follow up', 'follow up in', 'future follow-up',
  'currently unqualified', 'no show', 'needs rescheduling'
]

/** Stages that indicate active engagement / in-progress conversations */
const WARM_LEAD_PATTERNS = [
  'connected', 'engaged', 'needs scheduling', 'intro call scheduled',
  'intro call completed', "qa'd lead", 'reconnected',
  'intro call scheduled (set)', 'intro call completed (shown)',
  'a2p submitted', 'needs review', 'resubmitted',
  'begin work', 'onboarding', 'quoted', 'claimed', 'documents collected'
]

/** Stages that indicate high-intent / close to closing */
const HOT_LEAD_PATTERNS = [
  'appointment set', 'showed', 'analysis call', 'analysis call scheduled',
  'analysis call completed', 'negotiation', 'negotiations', 'negotiations/follow up',
  'in-negotiation', 'closing', 'meeting scheduled', 'meeting shown',
  'first seo lead'
]

function matchesAny(stageName: string, patterns: string[]): boolean {
  const lower = stageName.toLowerCase().trim()
  return patterns.some((p) => lower.includes(p))
}

/**
 * Get the baseline temperature from the source stage name.
 * Unrecognized stages default to Cold Lead.
 */
function getStageBaseline(stageName: string): PulseStage {
  if (matchesAny(stageName, HOT_LEAD_PATTERNS)) return 'Hot Lead'
  if (matchesAny(stageName, WARM_LEAD_PATTERNS)) return 'Warm Lead'
  if (matchesAny(stageName, COLD_LEAD_PATTERNS)) return 'Cold Lead'

  // Fallback: unrecognized stages default to Cold Lead
  log.warn(`Unrecognized source stage "${stageName}", defaulting to Cold Lead`)
  return 'Cold Lead'
}

// ── Temperature rank for demotion logic ─────────────────────────────

const TEMP_RANK: Record<PulseStage, number> = {
  'Cold Lead': 1,
  'Warm Lead': 2,
  'Hot Lead': 3,
  'Opted Out': -1,
  'Sold': 4
}

/**
 * Apply recency-based demotion to a baseline temperature.
 * We only demote — never promote based on recency alone.
 *
 * @param baseline  - Temperature from stage mapping
 * @param daysSinceActivity - Days since last opp update or contact activity
 * @param thresholds - { hotMax, warmMax, coldMax } in days
 */
function applyRecencyDemotion(
  baseline: PulseStage,
  daysSinceActivity: number,
  thresholds: { hotMax: number; warmMax: number; coldMax: number }
): PulseStage {
  // Terminal stages are never demoted
  if (baseline === 'Opted Out' || baseline === 'Sold') return baseline

  const rank = TEMP_RANK[baseline]

  // Beyond cold threshold: everything becomes Cold Lead
  if (daysSinceActivity > thresholds.coldMax) {
    return 'Cold Lead'
  }

  // Beyond warm threshold: demote Hot → Warm, leave others
  if (daysSinceActivity > thresholds.warmMax) {
    return rank >= TEMP_RANK['Hot Lead'] ? 'Warm Lead' : baseline
  }

  // Beyond hot threshold: demote Hot → Warm if stale
  if (daysSinceActivity > thresholds.hotMax) {
    return rank >= TEMP_RANK['Hot Lead'] ? 'Warm Lead' : baseline
  }

  return baseline
}

// ── Main mapping function ───────────────────────────────────────────

export interface PulseMappingInput {
  /** GHL opportunity status: open, won, lost, abandoned */
  status: string
  /** Name of the source pipeline stage */
  stageName: string
  /** ISO date string of last opportunity update */
  updatedAt: string
  /** Optional: last contact activity date (more accurate than opp update) */
  lastContactedAt?: string | null
}

export interface PulseMappingThresholds {
  hotMax: number   // TEMP_HOT_MAX days
  warmMax: number  // TEMP_WARM_MAX days
  coldMax: number  // TEMP_COLD_MAX days
}

export interface PulseMappingResult {
  stage: PulseStage
  reason: string
}

export function mapToPulseStage(
  input: PulseMappingInput,
  thresholds: PulseMappingThresholds
): PulseMappingResult {
  const { status, stageName, updatedAt, lastContactedAt } = input

  // ── Layer 1: Status overrides ──
  if (status === 'won' || matchesAny(stageName, WON_STAGE_PATTERNS)) {
    return { stage: 'Sold', reason: `status=${status}, stage="${stageName}"` }
  }

  if (
    status === 'lost' ||
    status === 'abandoned' ||
    matchesAny(stageName, LOST_STAGE_PATTERNS)
  ) {
    return { stage: 'Opted Out', reason: `status=${status}, stage="${stageName}"` }
  }

  // ── Layer 2: Hybrid — stage baseline + recency demotion ──
  const baseline = getStageBaseline(stageName)

  // Calculate days since last activity
  const activityDate = lastContactedAt ?? updatedAt
  const daysSince = activityDate
    ? Math.floor((Date.now() - new Date(activityDate).getTime()) / (1000 * 60 * 60 * 24))
    : 999 // No date = treat as very stale

  const finalStage = applyRecencyDemotion(baseline, daysSince, thresholds)

  const demoted = finalStage !== baseline
  const reason = demoted
    ? `stage="${stageName}" → baseline=${baseline}, demoted to ${finalStage} (${daysSince}d since activity)`
    : `stage="${stageName}" → ${baseline} (${daysSince}d since activity)`

  return { stage: finalStage, reason }
}
