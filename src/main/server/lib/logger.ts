import { EventEmitter } from 'events'

export type LogLevel = 'INFO' | 'WARN' | 'ERROR'
export type LogSource =
  | 'sync-engine'
  | 'sync-pipelines'
  | 'sync-users'
  | 'sync-contacts'
  | 'sync-opportunities'
  | 'sync-conversations'
  | 'api'
  | 'write-back'
  | 'server'
  | 'database'
  | 'ghl-client'

export interface LogEntry {
  id: number
  timestamp: string
  level: LogLevel
  source: LogSource
  message: string
}

const MAX_BUFFER_SIZE = 1000

class LogBuffer extends EventEmitter {
  private buffer: LogEntry[] = []
  private nextId = 1

  push(level: LogLevel, source: LogSource, message: string): LogEntry {
    const entry: LogEntry = {
      id: this.nextId++,
      timestamp: new Date().toISOString(),
      level,
      source,
      message
    }

    this.buffer.push(entry)

    // Circular buffer: drop oldest when full
    if (this.buffer.length > MAX_BUFFER_SIZE) {
      this.buffer.shift()
    }

    this.emit('entry', entry)
    return entry
  }

  getEntries(opts?: {
    since?: string
    level?: LogLevel
    source?: LogSource
    limit?: number
  }): LogEntry[] {
    let entries = this.buffer

    if (opts?.since) {
      const sinceTime = new Date(opts.since).getTime()
      entries = entries.filter((e) => new Date(e.timestamp).getTime() > sinceTime)
    }

    if (opts?.level) {
      entries = entries.filter((e) => e.level === opts.level)
    }

    if (opts?.source) {
      entries = entries.filter((e) => e.source === opts.source)
    }

    const limit = opts?.limit ?? entries.length
    return entries.slice(-limit)
  }

  get size(): number {
    return this.buffer.length
  }
}

// Singleton log buffer shared across the process
export const logBuffer = new LogBuffer()

// Map from internal level names to LogLevel
const levelMap: Record<string, LogLevel> = {
  debug: 'INFO',
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR'
}

// Map from module names used in createLogger() to LogSource
const sourceMap: Record<string, LogSource> = {
  'sync-engine': 'sync-engine',
  'sync-pipelines': 'sync-pipelines',
  'sync-users': 'sync-users',
  'sync-contacts': 'sync-contacts',
  'sync-opportunities': 'sync-opportunities',
  'sync-conversations': 'sync-conversations',
  api: 'api',
  'write-back': 'write-back',
  server: 'server',
  database: 'database',
  'ghl-client': 'ghl-client'
}

type InternalLevel = 'debug' | 'info' | 'warn' | 'error'

const LEVEL_PRIORITY: Record<InternalLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3
}

const minLevel: InternalLevel = (process.env.LOG_LEVEL as InternalLevel) ?? 'info'

function log(level: InternalLevel, module: string, message: string, data?: unknown): void {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[minLevel]) return

  const timestamp = new Date().toISOString()
  const prefix = `[${timestamp}] [${level.toUpperCase()}] [${module}]`

  // Console output
  const fullMessage = data !== undefined ? `${message} ${typeof data === 'string' ? data : JSON.stringify(data)}` : message
  console[level === 'debug' ? 'log' : level](`${prefix} ${fullMessage}`)

  // Push to buffer (skip debug — buffer only gets INFO/WARN/ERROR)
  if (level !== 'debug') {
    const bufferLevel = levelMap[level] ?? 'INFO'
    const bufferSource = sourceMap[module] ?? 'server'
    logBuffer.push(bufferLevel, bufferSource, fullMessage)
  }
}

export function createLogger(module: string) {
  return {
    debug: (message: string, data?: unknown) => log('debug', module, message, data),
    info: (message: string, data?: unknown) => log('info', module, message, data),
    warn: (message: string, data?: unknown) => log('warn', module, message, data),
    error: (message: string, data?: unknown) => log('error', module, message, data)
  }
}
