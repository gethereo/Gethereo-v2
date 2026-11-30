// Proves, for real, that the starter project installs, type-checks, lints, builds and serves.
// Slow (needs the npm registry), so it has its own command: npm run test:scaffold
import { describe, expect, it } from 'vitest'
import { runBuild } from '../../src/server/agent/pipeline'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'
import { LocalDirSandbox } from '../support/local-sandbox'
import { MemoryStore } from '../support/fakes'

describe('starter project (real install, real checks)', () => {
  it('passes the whole check pipeline', async () => {
    const files = getScaffoldFiles('Demo Shop')
    expect(files.find((f) => f.path === 'package.json')?.content).toContain('"name": "demo-shop"')
    expect(files.some((f) => f.path === '.gitignore')).toBe(true)
    expect(files.some((f) => f.path === '.env')).toBe(false)

    const sandbox = await LocalDirSandbox.create()
    const store = new MemoryStore()
    const result = await runBuild(
      { provider: { name: 'e2b', create: async () => sandbox, connect: async () => sandbox, destroy: async () => undefined }, store },
      { files, costCredits: 2 },
    )
    const summary = result.results.map((r) => `${r.id}:${r.ok ? 'ok' : 'FAIL'}\n${r.ok ? '' : r.log}`).join('\n')
    expect(result.status, summary).toBe('succeeded')
    expect(result.results.map((r) => r.id)).toEqual(['install', 'typecheck', 'lint', 'build', 'smoke'])
    expect(result.results.at(-1)?.log).toContain('SMOKE OK')
    expect(store.settled[0]?.actualCredits).toBe(2)
  })

  it('fails the type check when the code is broken, and says which step', async () => {
    const files = getScaffoldFiles().map((f) =>
      f.path === 'src/App.tsx' ? { ...f, content: f.content.replace('export default function App() {', 'export default function App(): number {') } : f,
    )
    const sandbox = await LocalDirSandbox.create()
    const store = new MemoryStore()
    const result = await runBuild({ provider: { name: 'e2b', create: async () => sandbox, connect: async () => sandbox, destroy: async () => undefined }, store }, { files, costCredits: 2 })
    expect(result.status).toBe('failed')
    expect(result.errorCode).toBe('check_failed:typecheck')
    expect(store.settled[0]?.actualCredits).toBe(0)
  })
})
