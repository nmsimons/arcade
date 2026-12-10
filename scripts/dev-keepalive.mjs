#!/usr/bin/env node
// Runs the Vite dev server and keeps it running: if Vite exits on its own (a crash, a config error, the port briefly
// taken), it starts again after a short backoff. It stops only when it is told to (Ctrl-C, SIGTERM or SIGHUP, as the
// Claude app's preview pane sends on Stop or quit) or when the process that started it goes away, on macOS, Linux
// and Windows alike.
//
//   node scripts/dev-keepalive.mjs [--port 5173] [extra vite args...]
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const args = process.argv.slice(2)
if (!args.includes('--port')) args.push('--port', '5173')
if (!args.includes('--strictPort')) args.push('--strictPort')
const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin', 'vite.js')
const log = message => console.log(`[keepalive] ${new Date().toLocaleTimeString()} ${message}`)

const MIN_DELAY = 1000, MAX_DELAY = 30_000, STABLE_RUN = 60_000
let child = null, stopping = false, delay = MIN_DELAY, timer = null

function start() {
  timer = null
  const started = Date.now()
  child = spawn(process.execPath, [vite, ...args], { stdio: 'inherit', env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' } })
  log(`started vite (pid ${child.pid}) with ${args.join(' ')}`)
  child.on('exit', (code, signal) => {
    child = null
    if (stopping) return
    // A run that stayed up a while resets the backoff; quick repeated failures back off up to 30 seconds.
    if (Date.now() - started > STABLE_RUN) delay = MIN_DELAY
    log(`vite exited (${signal ?? `code ${code}`}); restarting in ${delay / 1000}s`)
    timer = setTimeout(start, delay)
    delay = Math.min(delay * 2, MAX_DELAY)
  })
}

function stop(reason) {
  if (stopping) return
  stopping = true
  log(`stopping: ${reason}`)
  if (timer) clearTimeout(timer)
  if (!child) process.exit(0)
  const kill = setTimeout(() => child?.kill('SIGKILL'), 5000)
  child.once('exit', () => { clearTimeout(kill); process.exit(0) })
  child.kill('SIGTERM')
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stop(signal))
// If whatever started this goes away without signalling (the app quits or crashes), stop rather than linger as an
// orphan holding the port. macOS and Linux reparent an orphan (so ppid changes), but Windows never does, so also ask
// whether the parent still exists: signal 0 sends nothing and only checks, on every platform.
const parent = process.ppid
function parentAlive() {
  if (process.ppid !== parent || process.ppid === 1) return false
  try { process.kill(parent, 0); return true } catch (error) { return error.code === 'EPERM' }
}
setInterval(() => { if (!parentAlive()) stop('parent process ended') }, 2000).unref()

start()
