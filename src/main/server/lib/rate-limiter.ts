/**
 * Token-bucket rate limiter that serializes concurrent callers.
 *
 * When multiple async callers hit acquire() simultaneously, they queue up
 * and are released one at a time at the configured rate — no races.
 */
export class RateLimiter {
  private tokens: number
  private maxTokens: number
  private refillRate: number // tokens per second
  private lastRefill: number
  private queue: (() => void)[] = []
  private draining = false

  constructor(opts: { maxTokens: number; refillRate: number }) {
    this.maxTokens = opts.maxTokens
    this.tokens = opts.maxTokens
    this.refillRate = opts.refillRate
    this.lastRefill = Date.now()
  }

  private refill(): void {
    const now = Date.now()
    const elapsed = (now - this.lastRefill) / 1000
    this.tokens = Math.min(this.maxTokens, this.tokens + elapsed * this.refillRate)
    this.lastRefill = now
  }

  async acquire(): Promise<void> {
    return new Promise<void>((resolve) => {
      this.queue.push(resolve)
      this.drain()
    })
  }

  private async drain(): Promise<void> {
    if (this.draining) return
    this.draining = true

    while (this.queue.length > 0) {
      this.refill()

      if (this.tokens >= 1) {
        this.tokens -= 1
        const next = this.queue.shift()!
        next()
      } else {
        // Wait until we have at least 1 token
        const waitMs = Math.ceil(((1 - this.tokens) / this.refillRate) * 1000)
        await new Promise((resolve) => setTimeout(resolve, waitMs))
      }
    }

    this.draining = false
  }
}

export async function exponentialBackoff(
  baseSeconds: number,
  attempt: number = 0
): Promise<void> {
  const delayMs = Math.min(baseSeconds * 1000 * Math.pow(2, attempt), 60000)
  const jitter = Math.random() * 1000
  await new Promise((resolve) => setTimeout(resolve, delayMs + jitter))
}
