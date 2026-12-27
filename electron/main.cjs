'use strict'

const path = require('node:path')
const fs = require('node:fs')
const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  protocol,
  shell,
  screen,
} = require('electron')

const APP_SCHEME = 'app'
const APP_HOST = 'promptcraft'
const DIST_DIR = path.resolve(__dirname, '..', 'dist')
const ICON_PATH = path.resolve(__dirname, '..', 'build', 'icon.ico')
const WINDOW_STATE_FILE = 'window-state.json'

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
}

// Register privileged custom scheme BEFORE app ready so IndexedDB, localStorage,
// fetch('/data/...'), and ES modules behave identically to a secure HTTPS origin.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

/** @type {BrowserWindow | null} */
let mainWindow = null

function getWindowStatePath() {
  return path.join(app.getPath('userData'), WINDOW_STATE_FILE)
}

function loadWindowState() {
  const defaults = { width: 1460, height: 920, isMaximized: false }
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf-8')
    const parsed = JSON.parse(raw)
    if (
      typeof parsed.width === 'number' &&
      typeof parsed.height === 'number' &&
      parsed.width >= 960 &&
      parsed.height >= 640
    ) {
      const state = {
        width: Math.round(parsed.width),
        height: Math.round(parsed.height),
        x: typeof parsed.x === 'number' ? Math.round(parsed.x) : undefined,
        y: typeof parsed.y === 'number' ? Math.round(parsed.y) : undefined,
        isMaximized: Boolean(parsed.isMaximized),
      }

      // Ensure restored window position stays visible on at least one display
      if (state.x !== undefined && state.y !== undefined) {
        const visible = screen.getAllDisplays().some((d) => {
          const b = d.workArea
          return (
            state.x + 80 >= b.x &&
            state.x < b.x + b.width - 80 &&
            state.y >= b.y &&
            state.y < b.y + b.height - 60
          )
        })
        if (!visible) {
          delete state.x
          delete state.y
        }
      }
      return state
    }
  } catch {
    // Use default bounds on first launch
  }
  return defaults
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return
  try {
    const isMaximized = win.isMaximized()
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds()
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        isMaximized,
      }),
      'utf-8',
    )
  } catch {
    // Ignore non-fatal state write errors
  }
}

function getTitleBarOverlayStyle(mode) {
  if (mode === 'light') {
    return {
      color: '#F8FAFC',
      symbolColor: '#334155',
      height: 52,
    }
  }
  return {
    color: '#131B2E',
    symbolColor: '#CBD5E1',
    height: 52,
  }
}

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const reqUrl = new URL(request.url)
      const pathname = decodeURIComponent(reqUrl.pathname || '/')
      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
      let filePath = path.resolve(DIST_DIR, rel)

      // Strict path traversal guard inside dist/
      if (!filePath.startsWith(DIST_DIR)) {
        return new Response('Forbidden', { status: 403 })
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html')
      }

      const ext = path.extname(filePath).toLowerCase()
      const contentType = MIME_TYPES[ext] || 'application/octet-stream'
      const data = await fs.promises.readFile(filePath)

      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        },
      })
    } catch (err) {
      return new Response(
        `Asset load error: ${err instanceof Error ? err.message : String(err)}`,
        { status: 500 },
      )
    }
  })
}

function createMainWindow() {
  const savedState = loadWindowState()
  const isWin = process.platform === 'win32'

  const win = new BrowserWindow({
    width: savedState.width,
    height: savedState.height,
    x: savedState.x,
    y: savedState.y,
    minWidth: 960,
    minHeight: 640,
    title: 'PromptCraft Studio',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: '#0F172A',
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: isWin ? 'hidden' : 'default',
    titleBarOverlay: isWin ? getTitleBarOverlayStyle('dark') : false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })

  Menu.setApplicationMenu(null)
  win.setMenuBarVisibility(false)

  win.once('ready-to-show', () => {
    if (savedState.isMaximized) {
      win.maximize()
    }
    win.show()
  })

  // Persist window geometry cleanly
  let saveTimer = null
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => saveWindowState(win), 250)
  }
  win.on('resize', scheduleSave)
  win.on('move', scheduleSave)
  win.on('close', () => saveWindowState(win))
  win.on('closed', () => {
    mainWindow = null
  })

  // Prevent accidental file drops or external links from navigating away from the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_SCHEME}://${APP_HOST}`)) {
      event.preventDefault()
      if (url.startsWith('http://') || url.startsWith('https://')) {
        void shell.openExternal(url)
      }
    }
  })

  const devUrl = process.env.PROMPTCRAFT_DEV_URL
  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadURL(`${APP_SCHEME}://${APP_HOST}/`)
  }

  mainWindow = win
  return win
}

// Enforce single desktop instance
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    registerAppProtocol()

    ipcMain.on('promptcraft:set-titlebar-theme', (_event, mode) => {
      if (
        mainWindow &&
        !mainWindow.isDestroyed() &&
        process.platform === 'win32' &&
        typeof mainWindow.setTitleBarOverlay === 'function'
      ) {
        mainWindow.setTitleBarOverlay(
          getTitleBarOverlayStyle(mode === 'light' ? 'light' : 'dark'),
        )
      }
    })

    createMainWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
