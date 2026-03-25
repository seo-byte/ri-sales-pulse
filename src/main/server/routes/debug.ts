import { Router } from 'express'
import type { AppConfig } from '../lib/env'
import { createLogger } from '../lib/logger'

const log = createLogger('api')

interface ProbeResult {
  label: string
  endpoint: string
  fullUrl: string
  statusCode: number
  success: boolean
  bodyPreview: string
  headers: Record<string, string>
}

async function probeEndpoint(
  baseUrl: string,
  path: string,
  params: Record<string, string>,
  headers: Record<string, string>,
  label: string
): Promise<ProbeResult> {
  const url = new URL(path, baseUrl)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  const fullUrl = url.toString()

  log.info(`[debug] Probing: ${label}`)
  log.info(`[debug]   URL: ${fullUrl}`)
  log.info(`[debug]   Headers: Version=${headers['Version']}`)

  try {
    const response = await fetch(fullUrl, { method: 'GET', headers })
    const body = await response.text()
    const bodyPreview = body.length > 500 ? body.slice(0, 500) + '...' : body

    log.info(`[debug]   Result: ${response.status} ${response.statusText}`)
    log.info(`[debug]   Body: ${bodyPreview}`)

    return {
      label,
      endpoint: path,
      fullUrl,
      statusCode: response.status,
      success: response.status >= 200 && response.status < 300,
      bodyPreview,
      headers: { ...headers, Authorization: 'Bearer ***REDACTED***' }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    log.error(`[debug]   Fetch error: ${msg}`)
    return {
      label,
      endpoint: path,
      fullUrl,
      statusCode: 0,
      success: false,
      bodyPreview: `Fetch error: ${msg}`,
      headers: { ...headers, Authorization: 'Bearer ***REDACTED***' }
    }
  }
}

export function debugRoutes(config: AppConfig): Router {
  const router = Router()

  router.get('/test-users-endpoint', async (_req, res) => {
    const apiKey = config.GHL_API_KEY
    const locationId = config.GHL_LOCATION_ID
    const baseUrl = 'https://services.leadconnectorhq.com'

    if (!apiKey || !locationId) {
      res.json({
        error: 'Missing GHL_API_KEY or GHL_LOCATION_ID in config',
        apiKeySet: !!apiKey,
        locationIdSet: !!locationId
      })
      return
    }

    const baseHeaders: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      Version: '2021-07-28',
      'Content-Type': 'application/json'
    }

    log.info('[debug] ====== Users Endpoint Diagnostic ======')
    log.info(`[debug] Location ID: ${locationId}`)
    log.info(`[debug] API Key: ${apiKey.slice(0, 8)}...${apiKey.slice(-4)}`)

    // First: pipeline comparison (known working)
    log.info('[debug] --- Pipeline comparison (known working) ---')
    const pipelineResult = await probeEndpoint(
      baseUrl,
      '/opportunities/pipelines',
      { locationId },
      baseHeaders,
      'Pipeline endpoint (known working)'
    )

    // Now probe user endpoint variations
    log.info('[debug] --- Users endpoint probes ---')
    const variations: { label: string; path: string; params: Record<string, string>; version: string }[] = [
      { label: 'GET /users/ + locationId (v2021-07-28)', path: '/users/', params: { locationId }, version: '2021-07-28' },
      { label: 'GET /users/search + locationId (v2021-07-28)', path: '/users/search', params: { locationId }, version: '2021-07-28' },
      { label: 'GET /locations/{id}/users (v2021-07-28)', path: `/locations/${locationId}/users`, params: {}, version: '2021-07-28' },
      { label: 'GET /locations/{id}/members (v2021-07-28)', path: `/locations/${locationId}/members`, params: {}, version: '2021-07-28' },
      { label: 'GET /users/ + companyId (v2021-07-28)', path: '/users/', params: { companyId: locationId }, version: '2021-07-28' },
      { label: 'GET /users/ + locationId (v2021-04-15)', path: '/users/', params: { locationId }, version: '2021-04-15' },
      { label: 'GET /locations/{id}/users (v2021-04-15)', path: `/locations/${locationId}/users`, params: {}, version: '2021-04-15' },
      { label: 'GET /users (no trailing slash)', path: '/users', params: { locationId }, version: '2021-07-28' },
    ]

    const results: ProbeResult[] = []
    for (const v of variations) {
      const headers = { ...baseHeaders, Version: v.version }
      const result = await probeEndpoint(baseUrl, v.path, v.params, headers, v.label)
      results.push(result)
    }

    // Summary
    const successes = results.filter((r) => r.success)
    log.info(`[debug] ====== Summary: ${successes.length}/${results.length} returned 2xx ======`)
    for (const s of successes) {
      log.info(`[debug] SUCCESS: ${s.label} → ${s.statusCode}`)
    }

    res.json({
      pipelineComparison: pipelineResult,
      attempts: results,
      summary: {
        total: results.length,
        successes: successes.length,
        working: successes.map((s) => s.label)
      }
    })
  })

  return router
}
