import { describe, expect, it } from 'vitest'
import { runBuild } from '../../src/server/agent/pipeline'
import { LIMITS } from '../../src/server/config/limits'
import { CHECKS } from '../../src/server/sandbox/checks'
import type { ExecResult } from '../../src/server/sandbox/types'
import { FakeSandbox, MemoryStore, failingProvider, fakeProvider } from '../support/fakes'

const files = [{ path: 'package.json', content: '{}' }]
const input = { files, costCredits: 2 }
const fail = (stdout = '', timedOut = false): ExecResult => ({ exitCode: timedOut ? -1 : 1, stdout, stderr: 'boom', timedOut })

function setup() {
  const sandbox = new FakeSandbox()
  const store = new MemoryStore()
  const provider = fakeProvider(sandbox)
  return { sandbox, store, provider }
}

describe('runBuild', () => {
  it('runs every check in order and succeeds, charging the cost', async () => {
    const { sandbox, store, provider } = setup()
    const r = await runBuild({ provider, store }, input)
    expect(r.status).toBe('succeeded')
    expect(sandbox.commands).toEqual(CHECKS.map((c) => c.command))
    expect(store.settled).toHaveLength(1)
    expect(store.settled[0]).toMatchObject({ finalStatus: 'succeeded', actualCredits: 2 })
    expect(sandbox.killCount).toBe(1)
    expect(sandbox.files.has('package.json')).toBe(true)
  })

  it('stops at the first failing check, refunds everything, and kills the sandbox', async () => {
    const { sandbox, store, provider } = setup()
    sandbox.script.set('npm run typecheck', fail('error TS2322'))
    const r = await runBuild({ provider, store }, input)
    expect(r).toMatchObject({ status: 'failed', errorCode: 'check_failed:typecheck' })
    expect(sandbox.commands).toEqual(['npm install --no-audit --no-fund --ignore-scripts', 'npm run typecheck'])
    expect(store.settled).toHaveLength(1)
    expect(store.settled[0]).toMatchObject({ finalStatus: 'failed', actualCredits: 0, errorCode: 'check_failed:typecheck' })
    expect(sandbox.killCount).toBe(1)
  })

  it('treats a step timeout as a failure', async () => {
    const { sandbox, store, provider } = setup()
    sandbox.script.set('npm run build', fail('', true))
    const r = await runBuild({ provider, store }, input)
    expect(r.status).toBe('failed')
    expect(r.results.at(-1)).toMatchObject({ id: 'build', timedOut: true, ok: false })
    expect(store.settled[0]?.actualCredits).toBe(0)
  })

  it('refunds fully when the sandbox is not available, and settles once', async () => {
    const store = new MemoryStore()
    const r = await runBuild({ provider: failingProvider, store }, input)
    expect(r).toMatchObject({ status: 'failed', errorCode: 'sandbox_unavailable' })
    expect(store.settled).toEqual([expect.objectContaining({ finalStatus: 'failed', actualCredits: 0, sandboxSeconds: 0 })])
  })

  it('rejects dangerous file sets before any sandbox is created', async () => {
    const { store, provider } = setup()
    const r = await runBuild({ provider, store }, { files: [{ path: '../evil', content: 'x' }], costCredits: 2 })
    expect(r.errorCode).toBe('files_rejected:path_traversal')
    expect(provider.creates).toBe(0)
    expect(store.settled[0]?.actualCredits).toBe(0)
  })

  it('stops when the user presses stop, kills the sandbox and refunds', async () => {
    const { sandbox, store, provider } = setup()
    store.stopAfterChecks = 2 // allow two checks, stop before the third
    const r = await runBuild({ provider, store }, input)
    expect(r.status).toBe('stopped')
    expect(sandbox.commands).toHaveLength(2)
    expect(sandbox.killCount).toBe(1)
    expect(store.settled[0]).toMatchObject({ finalStatus: 'stopped', actualCredits: 0 })
  })

  it('times out when the build budget runs out between steps', async () => {
    const { sandbox, store, provider } = setup()
    let t = 0
    const now = () => t
    sandbox.script.set(CHECKS[0]!.command, async () => {
      t += LIMITS.build.wallClockMs + 1
      return { exitCode: 0, stdout: '', stderr: '', timedOut: false }
    })
    const r = await runBuild({ provider, store, now }, input)
    expect(r).toMatchObject({ status: 'timed_out', errorCode: 'build_time_limit' })
    expect(store.settled[0]).toMatchObject({ finalStatus: 'timed_out', actualCredits: 0 })
  })

  it('caps each step by the time left in the budget', async () => {
    const { sandbox, store, provider } = setup()
    let t = 0
    const seen: number[] = []
    const orig = sandbox.exec.bind(sandbox)
    sandbox.exec = async (cmd: string, opts?: { timeoutMs: number }) => {
      seen.push(opts?.timeoutMs ?? -1)
      t += 100_000
      return orig(cmd)
    }
    await runBuild({ provider, store, now: () => t }, input)
    expect(Math.max(...seen)).toBeLessThanOrEqual(LIMITS.stepTimeoutMs.install)
    expect(seen.every((ms) => ms >= 1)).toBe(true)
  })

  it('still settles and kills the sandbox when something unexpected throws', async () => {
    const { sandbox, store, provider } = setup()
    sandbox.writeFiles = async () => {
      throw new Error('disk exploded with key sk-or-v1-' + 'z'.repeat(30))
    }
    const r = await runBuild({ provider, store }, input)
    expect(r).toMatchObject({ status: 'failed', errorCode: 'internal_error' })
    expect(sandbox.killCount).toBe(1)
    expect(store.settled).toHaveLength(1)
    expect(store.settled[0]?.actualCredits).toBe(0)
    expect(JSON.stringify(store.events)).not.toContain('zzzzzzzz')
  })

  it('survives a sandbox that fails to die', async () => {
    const { sandbox, store, provider } = setup()
    sandbox.kill = async () => {
      throw new Error('cannot kill')
    }
    const r = await runBuild({ provider, store }, input)
    expect(r.status).toBe('succeeded')
    expect(store.settled).toHaveLength(1)
  })

  it('scrubs secrets and truncates big logs in stored events', async () => {
    const { sandbox, store, provider } = setup()
    const secret = 'sk-or-v1-' + 'q'.repeat(30)
    sandbox.script.set('npm run lint', fail(`${'noise '.repeat(20_000)} token=${secret}`))
    await runBuild({ provider, store }, input)
    const text = JSON.stringify(store.events)
    expect(text).not.toContain('qqqqqqqq')
    for (const e of store.events) {
      expect(new TextEncoder().encode(JSON.stringify(e.payload)).length).toBeLessThanOrEqual(LIMITS.output.maxEventPayloadBytes + 200)
    }
  })

  it('reports the status events in a sensible order', async () => {
    const { store, provider } = setup()
    await runBuild({ provider, store }, input)
    expect(store.statuses[0]).toBe('building')
    expect(store.statuses).toContain('checking')
    const kinds = store.events.map((e) => e.type)
    expect(kinds[0]).toBe('status')
    expect(kinds.at(-1)).toBe('status')
  })
})
