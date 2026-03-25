import { app, BrowserWindow } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { loadEnv } from './server/lib/env'
import { initDatabase } from './server/db'
import { createApp } from './server'
import { createLogger } from './server/lib/logger'

const log = createLogger('main')

let mainWindow: BrowserWindow | null = null

async function bootstrap(): Promise<void> {
  const config = loadEnv()
  log.info('Configuration loaded')

  const db = initDatabase(config.DB_PATH)
  const { app: expressApp, context } = createApp(db, config)

  // Start Express server
  const server = expressApp.listen(config.APP_PORT, () => {
    log.info(`Express server listening on port ${config.APP_PORT}`)
  })

  // Start sync engine (non-blocking — runs in background)
  context.syncEngine.start().catch((err) => {
    log.error('Sync engine failed to start', err)
  })

  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'RI Sales Pulse — Admin',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // Load the renderer
  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Cleanup on app quit
  app.on('before-quit', () => {
    context.syncEngine.stop()
    server.close()
    db.close()
    log.info('Cleanup complete')
  })
}

app.whenReady().then(bootstrap)

app.on('window-all-closed', () => {
  app.quit()
})
