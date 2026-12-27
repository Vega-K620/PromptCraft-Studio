#!/usr/bin/env node
/**
 * Fast live-preview launcher for PromptCraft Studio.
 * Starts Vite dev server (HMR hot-reload, no exe packaging wait) on 127.0.0.1:5173
 * and opens a standalone desktop-style Edge/Chrome app window immediately.
 */
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')
const HOST = '127.0.0.1'
const BASE_PORT = Number(process.env.PROMPTCRAFT_DEV_PORT || 5173)
// Keep Edge/Chrome profile outside the workspace root so Vite's fs watcher never hits locked Chromium session files
const PROFILE_DIR = path.join(
  process.env.LOCALAPPDATA || os.tmpdir(),
  'PromptCraft Studio DevProfile',
)

function fetchTitleCheck(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 600 }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        if (body.length < 4096) body += chunk
      })
      res.on('end', () => {
        resolve({
          up: res.statusCode !== undefined && res.statusCode < 500,
          isPromptCraft: body.includes('PromptCraft Studio'),
        })
      })
    })
    req.on('error', () => resolve({ up: false, isPromptCraft: false }))
    req.on('timeout', () => {
      req.destroy()
      resolve({ up: false, isPromptCraft: false })
    })
  })
}

async function waitForServer(url, maxWaitMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < maxWaitMs) {
    const probe = await fetchTitleCheck(url)
    if (probe.up) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

function findAppBrowser() {
  if (process.platform !== 'win32') return null
  const localAppData = process.env.LOCALAPPDATA || ''
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ]
  for (const exe of candidates) {
    if (exe && fs.existsSync(exe)) return exe
  }
  return null
}

function openPreviewWindow(url) {
  const browserExe = findAppBrowser()
  if (browserExe) {
    fs.mkdirSync(PROFILE_DIR, { recursive: true })
    const child = spawn(
      browserExe,
      [
        `--app=${url}`,
        `--user-data-dir=${PROFILE_DIR}`,
        '--window-size=1460,920',
        '--no-first-run',
        '--no-default-browser-check',
      ],
      { detached: true, stdio: 'ignore' },
    )
    child.unref()
    return
  }

  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref()
  }
}

async function resolvePort() {
  for (let offset = 0; offset < 10; offset++) {
    const port = BASE_PORT + offset
    const url = `http://${HOST}:${port}`
    const probe = await fetchTitleCheck(url)
    if (!probe.up) {
      return { port, url, reuse: false }
    }
    if (probe.isPromptCraft) {
      return { port, url, reuse: true }
    }
  }
  return { port: BASE_PORT, url: `http://${HOST}:${BASE_PORT}`, reuse: false }
}

async function main() {
  const target = await resolvePort()
  if (target.reuse) {
    console.log(`[PromptCraft Studio] Preview server already running at ${target.url}, opening window...`)
    openPreviewWindow(target.url)
    return
  }

  console.log(`[PromptCraft Studio] Starting Vite HMR preview server at ${target.url} ...`)
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!fs.existsSync(viteBin)) {
    console.error(`[PromptCraft Studio] Missing Vite binary: ${viteBin}. Please run npm install first.`)
    process.exit(1)
  }

  const server = spawn(
    process.execPath,
    [viteBin, '--host', HOST, '--port', String(target.port), '--strictPort'],
    {
      cwd: ROOT,
      stdio: 'inherit',
    },
  )

  server.on('error', (err) => {
    console.error('[PromptCraft Studio] Failed to launch Vite:', err)
    process.exit(1)
  })

  server.on('exit', (code) => {
    process.exit(code ?? 0)
  })

  const ready = await waitForServer(target.url)
  if (!ready) {
    console.error(`[PromptCraft Studio] Timed out waiting for ${target.url}`)
    server.kill()
    process.exit(1)
  }

  console.log(`[PromptCraft Studio] Ready! Opening standalone preview window (${target.url})`)
  console.log('[PromptCraft Studio] Keep this window open for live hot-reload. Close it to stop the server.')
  openPreviewWindow(target.url)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
