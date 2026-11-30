// Smoke test: serve the production build and check that the page and its assets really load.
import { spawn } from 'node:child_process'

const PORT = 4179
const base = `http://127.0.0.1:${PORT}`
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => (serverLog += d))

function fail(message) {
  console.error('SMOKE FAILED: ' + message)
  if (serverLog) console.error(serverLog.slice(-1500))
  server.kill('SIGKILL')
  process.exit(1)
}

async function waitUntilUp() {
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    try {
      const res = await fetch(base + '/')
      if (res.status) return res
    } catch {
      /* not ready yet */
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  return fail('server did not start in time')
}

const home = await waitUntilUp()
if (home.status !== 200) fail(`GET / returned ${home.status}`)
const html = await home.text()
if (!html.includes('id="root"')) fail('page has no root element')
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
if (assets.length === 0) fail('page references no built assets')
for (const a of assets) {
  const res = await fetch(base + a)
  if (res.status !== 200) fail(`asset ${a} returned ${res.status}`)
}
console.log(`SMOKE OK: / and ${assets.length} assets answered 200`)
server.kill('SIGKILL')
process.exit(0)
