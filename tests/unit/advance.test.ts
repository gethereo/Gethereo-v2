import { describe, expect, it } from 'vitest'
import { advanceBuild, LEASE_SECONDS } from '../../src/server/builds/advance'
import { LIMITS } from '../../src/server/config/limits'
import { CHECKS } from '../../src/server/sandbox/checks'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'
import { SandboxProviderError } from '../../src/server/sandbox/types'
import { FakeSandbox, failingProvider, fakeProvider } from '../support/fakes'
import { MemoryJobStore } from '../support/memory-job-store'

const files = async () => [{ path: 'package.json', content: '{}' }]

function setup(partial = {}) {
  let t = 1_000_000
  const now = () => t
  const sandbox = new FakeSandbox()
  const store = new MemoryJobStore(partial, now)
  const provider = fakeProvider(sandbox)
  const deps = { provider, store, files, now }
  return { sandbox, store, provider, deps, advance: (ms = 0) => { t += ms; return advanceBuild(deps, 'b1') }, tick: (ms: number) => { t += ms } }
}

async function runToEnd(s: ReturnType<typeof setup>, maxCalls = 30) {
  let last
  for (let i = 0; i < maxCalls; i++) {
    last = await s.advance(1000)
    if (last.state === 'done') return last
  }
  throw new Error('did not finish')
}

describe('advanceBuild', () => {
  it('goes setup -> five checks -> succeeded, one small step per call', async () => {
    const s = setup()
    expect(await s.advance()).toEqual({ state: 'progress', status: 'building' })
    expect(s.store.rec.sandboxId).toBe('fake-sandbox-1')
    for (let i = 0; i < CHECKS.length - 1; i++) expect(await s.advance()).toEqual({ state: 'progress', status: 'checking' })
    expect(await s.advance()).toMatchObject({ state: 'done', status: 'succeeded' })
    expect(s.sandbox.commands).toEqual([...CHECKS.map((c) => c.command), 'node scripts/pack-preview.mjs'])
    expect(s.store.settled).toHaveLength(1)
    expect(s.store.settled[0]).toMatchObject({ finalStatus: 'succeeded', actualCredits: 2 })
    expect(s.sandbox.killCount).toBe(1)
  })

  it('a failing check ends the build, refunds everything, deletes the sandbox', async () => {
    const s = setup()
    s.sandbox.script.set('npm run lint', { exitCode: 1, stdout: 'lint error', stderr: '', timedOut: false })
    const r = await runToEnd(s)
    expect(r).toMatchObject({ state: 'done', status: 'failed', errorCode: 'check_failed:lint' })
    expect(s.store.settled[0]).toMatchObject({ actualCredits: 0, errorCode: 'check_failed:lint' })
    expect(s.sandbox.killCount).toBe(1)
    expect(s.sandbox.commands).not.toContain('npm run build')
  })

  it('refuses a second worker while the first holds the build', async () => {
    const s = setup()
    await s.deps.store.claim()
    expect(await advanceBuild(s.deps, 'b1')).toEqual({ state: 'idle' })
    expect(s.provider.creates).toBe(0)
  })

  it('does nothing for a finished build', async () => {
    const s = setup({ status: 'succeeded' })
    expect(await s.advance()).toEqual({ state: 'idle' })
    expect(s.store.settled).toHaveLength(0)
  })

  it('stop request: kills the sandbox and refunds, even mid-way', async () => {
    const s = setup()
    await s.advance()
    await s.advance()
    s.store.requestStop()
    expect(await s.advance()).toMatchObject({ state: 'done', status: 'stopped' })
    expect(s.store.settled[0]).toMatchObject({ finalStatus: 'stopped', actualCredits: 0 })
    expect(s.sandbox.killCount).toBe(1)
  })

  it('a stop before the sandbox exists creates nothing and still settles', async () => {
    const s = setup({ stopRequested: true })
    expect(await s.advance()).toMatchObject({ state: 'done', status: 'stopped' })
    expect(s.provider.creates).toBe(0)
    expect(s.store.settled).toHaveLength(1)
  })

  it('times out when the wall-clock budget is spent, with a refund', async () => {
    const s = setup()
    await s.advance()
    expect(await s.advance(LIMITS.build.wallClockMs + 1)).toMatchObject({ state: 'done', status: 'timed_out', errorCode: 'build_time_limit' })
    expect(s.store.settled[0]).toMatchObject({ actualCredits: 0 })
    expect(s.sandbox.killCount).toBe(1)
  })

  it('caps a step by the time left, and calls that a time-out', async () => {
    const s = setup()
    await s.advance()
    const seen: number[] = []
    s.sandbox.exec = async (_c: string, o?: { timeoutMs: number }) => {
      seen.push(o?.timeoutMs ?? -1)
      return { exitCode: -1, stdout: '', stderr: '', timedOut: true }
    }
    const r = await s.advance(LIMITS.build.wallClockMs - 5_000)
    expect(seen[0]).toBeLessThanOrEqual(5_000)
    expect(r).toMatchObject({ status: 'timed_out' })
  })

  it('refunds when the sandbox is not available', async () => {
    const store = new MemoryJobStore()
    const r = await advanceBuild({ provider: failingProvider, store, files }, 'b1')
    expect(r).toMatchObject({ state: 'done', status: 'failed', errorCode: 'sandbox_unavailable' })
    expect(store.settled[0]).toMatchObject({ actualCredits: 0, sandboxSeconds: 0 })
  })

  it('records the real reason when the sandbox service rejects the request, and refunds', async () => {
    const store = new MemoryJobStore()
    const provider = { name: 'daytona' as const, create: async () => { throw new SandboxProviderError('http_error', 400, 'Cannot specify resources') }, connect: async () => { throw new Error('x') }, destroy: async () => undefined }
    const r = await advanceBuild({ provider, store, files }, 'b1')
    expect(r).toMatchObject({ state: 'done', status: 'failed', errorCode: 'sandbox_rejected' })
    expect(store.settled[0]).toMatchObject({ actualCredits: 0, sandboxSeconds: 0 })
    const log = store.events.find((e) => e.type === 'log')
    expect(log?.payload.detail).toContain('HTTP 400')
    expect(log?.payload.detail).toContain('Cannot specify resources')
  })

  it('asks the provider for the preset size from the limits file', async () => {
    const s = setup()
    let asked: unknown
    s.provider.create = async (o: unknown) => { asked = o; return s.sandbox }
    await s.advance()
    expect(asked).toMatchObject({ snapshot: LIMITS.sandbox.snapshot, ttlMs: LIMITS.sandbox.ttlMs })
  })

  it('rejects dangerous files before creating a sandbox', async () => {
    const s = setup()
    s.deps.files = async () => [{ path: '../x', content: '' }]
    expect(await advanceBuild(s.deps, 'b1')).toMatchObject({ status: 'failed', errorCode: 'files_rejected:path_traversal' })
    expect(s.provider.creates).toBe(0)
  })

  it('remembers the sandbox before uploading, so a failed upload still deletes it', async () => {
    const s = setup()
    s.sandbox.writeFiles = async () => { throw new Error('upload broke') }
    const r = await s.advance()
    expect(r).toMatchObject({ status: 'failed', errorCode: 'sandbox_write_failed' })
    expect(s.sandbox.killCount).toBe(1)
    expect(s.store.settled[0]?.actualCredits).toBe(0)
  })

  it('a lost sandbox ends the build with a refund', async () => {
    const s = setup()
    await s.advance()
    s.provider.connect = async () => { throw new Error('gone') }
    expect(await s.advance()).toMatchObject({ status: 'failed', errorCode: 'sandbox_lost' })
    expect(s.store.settled[0]?.actualCredits).toBe(0)
  })

  it('an unexpected error settles with a refund and hides secrets', async () => {
    const s = setup()
    s.deps.files = async () => { throw new Error('boom sk-or-v1-' + 'x'.repeat(30)) }
    const r = await advanceBuild(s.deps, 'b1')
    expect(r).toMatchObject({ status: 'failed', errorCode: 'internal_error' })
    expect(JSON.stringify(s.store.events)).not.toContain('xxxxxxxx')
  })

  it('if settling fails, the build stays open so the next call can finish it', async () => {
    const s = setup({ stopRequested: true })
    s.store.failSettleOnce = true
    expect(await s.advance()).toMatchObject({ state: 'done', status: 'failed', errorCode: 'internal_error' })
    // first settle threw inside finish(): the internal_error path settles again and succeeds
    expect(s.store.settled).toHaveLength(1)
  })

  it('records the sandbox time and a price estimate for every settled build', async () => {
    const s = setup()
    await s.advance()
    await runToEnd(s)
    const b = s.store.settled[0]!.breakdown
    expect(b.sandboxSeconds).toBeGreaterThan(0)
    expect(b.sandboxUsdEstimate).toBeGreaterThan(0)
  })

  it('writes check events for the timeline, in order', async () => {
    const s = setup()
    await runToEnd(s)
    const checks = s.store.events.filter((e) => e.type === 'check').map((e) => `${e.payload.id}:${e.payload.state}`)
    expect(checks.slice(0, 4)).toEqual(['install:running', 'install:passed', 'typecheck:running', 'typecheck:passed'])
  })

  it('the lease is longer than the longest single step', () => {
    expect(LEASE_SECONDS * 1000).toBeGreaterThan(Math.max(...Object.values(LIMITS.stepTimeoutMs)))
  })

  it('works with the real starter project files', async () => {
    const s = setup()
    s.deps.files = async () => getScaffoldFiles('Demo')
    const r = await runToEnd(s)
    expect(r).toMatchObject({ status: 'succeeded' })
    expect(s.sandbox.files.has('src/App.tsx')).toBe(true)
  })
})
