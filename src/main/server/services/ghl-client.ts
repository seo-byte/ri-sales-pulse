import { RateLimiter, exponentialBackoff } from '../lib/rate-limiter'
import { createLogger } from '../lib/logger'

const log = createLogger('ghl-client')

export class GHLApiError extends Error {
  constructor(
    public status: number,
    public body: string,
    public path: string
  ) {
    super(`GHL API ${status} on ${path}: ${body}`)
    this.name = 'GHLApiError'
  }
}

export interface GHLPipeline {
  id: string
  name: string
  stages: GHLPipelineStage[]
}

export interface GHLPipelineStage {
  id: string
  name: string
  position: number
}

export interface GHLOpportunity {
  id: string
  name: string
  pipelineId: string
  pipelineStageId: string
  status: string
  contactId?: string
  assignedTo?: string
  monetaryValue?: number
  createdAt: string
  updatedAt: string
}

export interface GHLContact {
  id: string
  firstName?: string
  lastName?: string
  name?: string
  email?: string
  phone?: string
  companyName?: string
  tags?: string[]
  assignedTo?: string
  dateOfBirth?: string
  address1?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
  source?: string
  website?: string
  customFields?: { id: string; key?: string; field_key?: string; value: unknown }[]
  [key: string]: unknown // catch any extra fields GHL returns
}

export interface GHLUser {
  id: string
  name: string
  email: string
  role: string
}

export interface GHLConversation {
  id: string
  contactId: string
  locationId?: string
  lastMessageDate?: string
  type?: string
  unreadCount?: number
}

export interface GHLMessage {
  id: string
  conversationId: string
  contactId: string
  body?: string
  contentType?: string
  direction: 'inbound' | 'outbound'
  type: string
  dateAdded: string
  [key: string]: unknown
}

interface PaginatedResponse<T> {
  data: T[]
  meta: {
    total: number
    currentPage: number
    nextPage: number | null
  }
}

export class GHLClient {
  private baseUrl = 'https://services.leadconnectorhq.com'
  private apiKey: string
  private locationId: string
  private rateLimiter: RateLimiter

  constructor(config: { apiKey: string; locationId: string }) {
    this.apiKey = config.apiKey
    this.locationId = config.locationId
    // GHL allows ~100 req/10s. Stay well under: burst of 5, sustain 3/sec.
    this.rateLimiter = new RateLimiter({ maxTokens: 5, refillRate: 3 })
  }

  private async request<T>(
    method: string,
    path: string,
    opts?: { params?: Record<string, string>; body?: unknown; attempt?: number }
  ): Promise<T> {
    await this.rateLimiter.acquire()

    const url = new URL(path, this.baseUrl)
    if (opts?.params) {
      Object.entries(opts.params).forEach(([k, v]) => url.searchParams.set(k, v))
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Version: '2021-07-28',
      'Content-Type': 'application/json'
    }

    const fetchOpts: RequestInit = { method, headers }
    if (opts?.body) {
      fetchOpts.body = JSON.stringify(opts.body)
    }

    const fullUrl = url.toString()
    log.debug(`${method} ${fullUrl}`)

    const response = await fetch(fullUrl, fetchOpts)

    if (response.status === 429) {
      const attempt = opts?.attempt ?? 0
      if (attempt >= 5) {
        throw new GHLApiError(429, 'Rate limit exceeded after 5 retries', fullUrl)
      }
      const retryAfter = parseInt(response.headers.get('retry-after') ?? '10', 10)
      log.warn(`Rate limited on ${fullUrl}, retrying in ${retryAfter}s (attempt ${attempt + 1})`)
      await exponentialBackoff(retryAfter, attempt)
      return this.request(method, path, { ...opts, attempt: attempt + 1 })
    }

    if (!response.ok) {
      const body = await response.text()
      const truncatedBody = body.length > 500 ? body.slice(0, 500) + '...' : body
      log.error(`${method} ${fullUrl} → ${response.status}: ${truncatedBody}`)
      throw new GHLApiError(response.status, truncatedBody, fullUrl)
    }

    return response.json() as Promise<T>
  }

  async testConnection(): Promise<{ ok: boolean; locationName?: string; error?: string }> {
    try {
      const result = await this.request<{ location: { name: string } }>(
        'GET',
        `/locations/${this.locationId}`
      )
      return { ok: true, locationName: result.location?.name }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      log.error('Connection test failed', message)
      return { ok: false, error: message }
    }
  }

  async getPipelines(): Promise<GHLPipeline[]> {
    log.info(`[getPipelines] GET ${this.baseUrl}/opportunities/pipelines?locationId=${this.locationId}`)
    log.info(`[getPipelines] Headers: Authorization=Bearer ${this.apiKey.slice(0, 8)}..., Version=2021-07-28`)
    const result = await this.request<{ pipelines: GHLPipeline[] }>(
      'GET',
      '/opportunities/pipelines',
      { params: { locationId: this.locationId } }
    )
    log.info(`[getPipelines] Success: ${result.pipelines?.length ?? 0} pipelines returned`)
    return result.pipelines ?? []
  }

  async searchOpportunities(
    pipelineId: string,
    page: number = 1,
    limit: number = 100
  ): Promise<{ opportunities: GHLOpportunity[]; total: number }> {
    const result = await this.request<{
      opportunities: GHLOpportunity[]
      meta: { total: number }
    }>('GET', '/opportunities/search', {
      params: {
        location_id: this.locationId,
        pipeline_id: pipelineId,
        page: String(page),
        limit: String(limit)
      }
    })
    return {
      opportunities: result.opportunities ?? [],
      total: result.meta?.total ?? 0
    }
  }

  async *paginateOpportunities(
    pipelineId: string,
    limit: number = 100
  ): AsyncGenerator<GHLOpportunity[]> {
    let page = 1
    let fetched = 0

    while (true) {
      const result = await this.searchOpportunities(pipelineId, page, limit)
      if (result.opportunities.length === 0) break

      yield result.opportunities
      fetched += result.opportunities.length

      if (fetched >= result.total) break
      page++
    }
  }

  async getContact(contactId: string): Promise<GHLContact | null> {
    try {
      const result = await this.request<{ contact: GHLContact }>(
        'GET',
        `/contacts/${contactId}`
      )
      return result.contact ?? null
    } catch (err) {
      if (err instanceof GHLApiError && err.status === 404) {
        log.warn(`Contact ${contactId} not found`)
        return null
      }
      throw err
    }
  }

  async getContacts(
    limit: number = 100,
    cursor?: { startAfter?: string; startAfterId?: string }
  ): Promise<{ contacts: GHLContact[]; meta: { total: number; startAfter?: string; startAfterId?: string } }> {
    const params: Record<string, string> = {
      locationId: this.locationId,
      limit: String(limit)
    }
    if (cursor?.startAfter) params.startAfter = cursor.startAfter
    if (cursor?.startAfterId) params.startAfterId = cursor.startAfterId

    const result = await this.request<{
      contacts: GHLContact[]
      meta: { total: number; startAfter?: string; startAfterId?: string; nextPage?: string; nextPageUrl?: string }
    }>('GET', '/contacts/', { params })

    return {
      contacts: result.contacts ?? [],
      meta: {
        total: result.meta?.total ?? 0,
        startAfter: result.meta?.startAfter,
        startAfterId: result.meta?.startAfterId
      }
    }
  }

  async *paginateContacts(limit: number = 100): AsyncGenerator<GHLContact[]> {
    let cursor: { startAfter?: string; startAfterId?: string } | undefined
    let fetched = 0

    while (true) {
      const result = await this.getContacts(limit, cursor)
      if (result.contacts.length === 0) break

      yield result.contacts
      fetched += result.contacts.length

      // Use cursor-based pagination
      if (result.meta.startAfterId) {
        cursor = {
          startAfter: result.meta.startAfter,
          startAfterId: result.meta.startAfterId
        }
      } else if (fetched >= result.meta.total) {
        break
      } else {
        // Fallback: use last contact's ID as cursor
        const lastContact = result.contacts[result.contacts.length - 1]
        if (lastContact) {
          cursor = { startAfterId: lastContact.id }
        } else {
          break
        }
      }
    }
  }

  async getUsers(): Promise<GHLUser[]> {
    log.info(`[getUsers] GET ${this.baseUrl}/users/?locationId=${this.locationId}`)
    log.info(`[getUsers] Headers: Authorization=Bearer ${this.apiKey.slice(0, 8)}..., Version=2021-07-28`)
    const result = await this.request<{ users: GHLUser[] }>('GET', '/users/', {
      params: { locationId: this.locationId }
    })
    log.info(`[getUsers] Success: ${result.users?.length ?? 0} users returned`)
    return result.users ?? []
  }

  async getCustomFields(): Promise<{ id: string; name: string; fieldKey: string; dataType?: string }[]> {
    try {
      const result = await this.request<{
        customFields: { id: string; name: string; fieldKey: string; dataType?: string }[]
      }>('GET', `/locations/${this.locationId}/customFields`)
      return result.customFields ?? []
    } catch (err) {
      log.warn('Failed to fetch custom fields definitions', err instanceof Error ? err.message : String(err))
      return []
    }
  }

  async searchConversations(contactId: string): Promise<GHLConversation[]> {
    const result = await this.request<{ conversations: GHLConversation[] }>(
      'GET',
      '/conversations/search',
      { params: { locationId: this.locationId, contactId } }
    )
    return result.conversations ?? []
  }

  async getConversationMessages(
    conversationId: string,
    lastMessageId?: string
  ): Promise<{ messages: GHLMessage[]; lastMessageId?: string }> {
    const params: Record<string, string> = {}
    if (lastMessageId) params.lastMessageId = lastMessageId

    const result = await this.request<{
      messages: { messages: GHLMessage[]; lastMessageId?: string }
    }>('GET', `/conversations/${conversationId}/messages`, { params })

    // GHL nests messages under messages.messages
    const inner = result.messages ?? result
    const messages = Array.isArray(inner) ? inner : (inner as any).messages ?? []
    const nextCursor = Array.isArray(inner) ? undefined : (inner as any).lastMessageId

    return { messages, lastMessageId: nextCursor }
  }

  async *paginateConversationMessages(
    conversationId: string,
    stopBefore?: string
  ): AsyncGenerator<GHLMessage[]> {
    let cursor: string | undefined
    const stopDate = stopBefore ? new Date(stopBefore).getTime() : 0

    while (true) {
      const result = await this.getConversationMessages(conversationId, cursor)
      if (!result.messages || result.messages.length === 0) break

      // Filter out messages older than stopBefore
      if (stopDate > 0) {
        const filtered = result.messages.filter(
          (m) => new Date(m.dateAdded).getTime() > stopDate
        )
        if (filtered.length > 0) yield filtered
        // If any were filtered out, we've hit the boundary — stop
        if (filtered.length < result.messages.length) break
      } else {
        yield result.messages
      }

      cursor = result.lastMessageId
      if (!cursor) break
    }
  }

  /**
   * Raw request that returns status + body without throwing on non-OK.
   * Used for diagnostics / endpoint probing.
   */
  async rawRequest(
    method: string,
    path: string,
    opts?: { params?: Record<string, string>; versionOverride?: string }
  ): Promise<{ url: string; status: number; body: string; headers: Record<string, string> }> {
    await this.rateLimiter.acquire()

    const url = new URL(path, this.baseUrl)
    if (opts?.params) {
      Object.entries(opts.params).forEach(([k, v]) => url.searchParams.set(k, v))
    }

    const version = opts?.versionOverride ?? '2021-07-28'
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Version: version,
      'Content-Type': 'application/json'
    }

    const fullUrl = url.toString()
    const response = await fetch(fullUrl, { method, headers })
    const body = await response.text()
    const truncated = body.length > 500 ? body.slice(0, 500) + '...' : body

    return {
      url: fullUrl,
      status: response.status,
      body: truncated,
      headers: { Authorization: 'Bearer ***REDACTED***', Version: version, 'Content-Type': 'application/json' }
    }
  }

  // ── Write methods for Pulse pipeline sync ──────────────────────────

  async createOpportunity(params: {
    pipelineId: string
    stageId: string
    name: string
    contactId?: string
    status?: string
    assignedTo?: string
    monetaryValue?: number
    customFields?: { id: string; field_value: unknown }[]
  }): Promise<{ id: string }> {
    const body: Record<string, unknown> = {
      pipelineId: params.pipelineId,
      pipelineStageId: params.stageId,
      locationId: this.locationId,
      name: params.name,
      status: params.status ?? 'open'
    }
    if (params.contactId) body.contactId = params.contactId
    if (params.assignedTo) body.assignedTo = params.assignedTo
    if (params.monetaryValue != null) body.monetaryValue = params.monetaryValue
    if (params.customFields?.length) body.customFields = params.customFields

    const result = await this.request<{ opportunity: { id: string } }>(
      'POST',
      '/opportunities/',
      { body }
    )
    return { id: result.opportunity.id }
  }

  async updateOpportunity(
    opportunityId: string,
    params: {
      pipelineId?: string
      stageId?: string
      name?: string
      status?: string
      assignedTo?: string
      monetaryValue?: number
      customFields?: { id: string; field_value: unknown }[]
    }
  ): Promise<void> {
    const body: Record<string, unknown> = {}
    if (params.pipelineId) body.pipelineId = params.pipelineId
    if (params.stageId) body.pipelineStageId = params.stageId
    if (params.name) body.name = params.name
    if (params.status) body.status = params.status
    if (params.assignedTo) body.assignedTo = params.assignedTo
    if (params.monetaryValue != null) body.monetaryValue = params.monetaryValue
    if (params.customFields?.length) body.customFields = params.customFields

    await this.request<unknown>('PUT', `/opportunities/${opportunityId}`, { body })
  }

  /** Diagnostic: probe multiple user endpoint variations */
  async diagnoseUsersEndpoint(): Promise<{
    pipelineComparison: { url: string; status: number; body: string; headers: Record<string, string> };
    attempts: { label: string; url: string; status: number; body: string; version: string }[];
  }> {
    const locationId = this.locationId

    // First: capture what the working pipeline request looks like
    log.info('[diagnostic] Fetching pipeline endpoint for comparison...')
    const pipelineResult = await this.rawRequest('GET', '/opportunities/pipelines', {
      params: { locationId }
    })
    log.info(`[diagnostic] Pipeline: ${pipelineResult.status} ${pipelineResult.url}`)
    log.info(`[diagnostic] Pipeline response: ${pipelineResult.body}`)

    // Endpoint variations to try
    const variations: { label: string; path: string; params: Record<string, string>; version: string }[] = [
      { label: '/users/ + locationId (v2021-07-28)', path: '/users/', params: { locationId }, version: '2021-07-28' },
      { label: '/users/ + locationId (v2021-04-15)', path: '/users/', params: { locationId }, version: '2021-04-15' },
      { label: '/users/search + locationId', path: '/users/search', params: { locationId }, version: '2021-07-28' },
      { label: '/locations/{id}/users', path: `/locations/${locationId}/users`, params: {}, version: '2021-07-28' },
      { label: '/locations/{id}/users (v2021-04-15)', path: `/locations/${locationId}/users`, params: {}, version: '2021-04-15' },
      { label: '/companies/users + locationId', path: '/companies/users', params: { locationId }, version: '2021-07-28' },
      { label: '/users (no trailing slash)', path: '/users', params: { locationId }, version: '2021-07-28' },
      { label: '/users/ + companyId=locationId', path: '/users/', params: { companyId: locationId }, version: '2021-07-28' },
    ]

    const attempts: { label: string; url: string; status: number; body: string; version: string }[] = []

    for (const v of variations) {
      log.info(`[diagnostic] Trying: ${v.label}`)
      try {
        const result = await this.rawRequest('GET', v.path, {
          params: v.params,
          versionOverride: v.version
        })
        log.info(`[diagnostic]   → ${result.status} ${result.url}`)
        log.info(`[diagnostic]   → Body: ${result.body}`)
        attempts.push({
          label: v.label,
          url: result.url,
          status: result.status,
          body: result.body,
          version: v.version
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        log.error(`[diagnostic]   → FETCH ERROR: ${msg}`)
        attempts.push({
          label: v.label,
          url: `${this.baseUrl}${v.path}`,
          status: 0,
          body: `Fetch error: ${msg}`,
          version: v.version
        })
      }
    }

    // Summary
    const successes = attempts.filter((a) => a.status >= 200 && a.status < 300)
    if (successes.length > 0) {
      log.info(`[diagnostic] SUCCESS: ${successes.map((s) => `${s.label} (${s.status})`).join(', ')}`)
    } else {
      log.warn('[diagnostic] No endpoint variations returned 2xx')
    }

    return { pipelineComparison: pipelineResult, attempts }
  }
}
