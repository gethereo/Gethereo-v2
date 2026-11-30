import { describe, expect, it } from 'vitest'
import { DaytonaError, WORKDIR, createDaytonaProvider, shellQuote, toolboxBase } from '../../src/server/sandbox/daytona'
import { selectProvider, isSandboxReady } from '../../src/server/sandbox/provider'
import { SandboxUnavailableError } from '../../src/server/sandbox/types'
import { estimateSandboxUsd } from '../../src/server/config/pricing'
import { LIMITS } from '../../src/server/config/limits'

const KEY = 'dtn_test_key_0123456789abcdef'
const OPTS = { ttlMs: LIMITS.sandbox.ttlMs, memoryMb: LIMITS.sandbox.memoryMb, vcpus: LIMITS.sandbox.vcpus }

interface Call { method: string; url: string; headers: Record<string, string>; body: unknown }

/** A tiny pretend Daytona. Each test shapes its behaviour through `state`. */
function fakeDaytona(state: { states?: string[]; createStatus?: number; execResult?: { exitCode: number; result: string }; execDelayMs?: number; deleteStatus?: number; downloadStatus?: number } = {}) {
  const calls: Call[] = []
  const states = [...(state.states ?? ['started'])]
  const f = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url)
    const headers = Object.fromEntries(Object.entries((init?.headers as Record<string, string>) ?? {}).map(([k, v]) => [k.toLowerCase(), v]))
    let body: unknown = init?.body
    if (typeof body === 'string') body = JSON.parse(body)
    calls.push({ method: init?.method ?? 'GET', url: u, headers, body })
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })
    if (u.endsWith('/sandbox') && init?.method === 'POST') {
      if (state.createStatus && state.createStatus !== 200) return json({ message: 'no' }, state.createStatus)
      return json({ id: 'sbx-1', state: 'creating', toolboxProxyUrl: 'https://proxy.example/toolbox' })
    }
    if (u.endsWith('/sandbox/sbx-1') && (init?.method ?? 'GET') === 'GET') {
      const s = states.length > 1 ? states.shift() : states[0]
      return json({ id: 'sbx-1', state: s, toolboxProxyUrl: 'https://proxy.example/toolbox' })
    }
    if (u.endsWith('/sandbox/sbx-1') && init?.method === 'DELETE') return new Response(null, { status: state.deleteStatus ?? 200 })
    if (u.includes('/toolbox/sbx-1/process/execute')) {
      if (state.execDelayMs) await new Promise((r) => setTimeout(r, state.execDelayMs))
      return json(state.execResult ?? { exitCode: 0, result: 'ok' })
    }
    if (u.includes('/toolbox/sbx-1/files/bulk-upload')) return json({ uploaded: true })
    if (u.includes('/toolbox/sbx-1/files/download')) return state.downloadStatus === 404 ? new Response('', { status: 404 }) : new Response('file text')
    return json({ message: 'unknown ' + u }, 404)
  }) as typeof fetch
  return { f, calls }
}

const provider = (fx: ReturnType<typeof fakeDaytona>) => createDaytonaProvider({ apiKey: KEY, fetchImpl: fx.f, pollIntervalMs: 1, sleep: async () => {} })

describe('Daytona provider', () => {
  it('creates a sandbox with hard limits, no env vars, and the key only in the Authorization header', async () => {
    const fx = fakeDaytona({ states: ['creating', 'starting', 'started'] })
    const sb = await provider(fx).create(OPTS)
    expect(sb.id).toBe('sbx-1')
    const create = fx.calls.find((c) => c.method === 'POST' && c.url.endsWith('/sandbox'))!
    expect(create.headers.authorization).toBe(`Bearer ${KEY}`)
    expect(create.body).toEqual({
      cpu: LIMITS.sandbox.vcpus, memory: 2, disk: LIMITS.sandbox.diskGb,
      autoStopInterval: LIMITS.sandbox.autoStopMinutes, autoDeleteInterval: 0,
      ttlMinutes: Math.ceil(LIMITS.sandbox.ttlMs / 60_000), public: false, labels: { app: 'gethereo-v2' },
    })
    expect(JSON.stringify(create.body)).not.toContain(KEY)
    expect(fx.calls.filter((c) => c.url.endsWith('/sandbox/sbx-1') && c.method === 'GET').length).toBe(3)
  })

  it('maps a rejected key or empty credit to "unavailable" and never leaks the key', async () => {
    for (const status of [401, 403, 402, 429]) {
      const fx = fakeDaytona({ createStatus: status })
      const err = await provider(fx).create(OPTS).catch((e: unknown) => e)
      expect(err).toBeInstanceOf(SandboxUnavailableError)
      expect(String((err as Error).message)).not.toContain(KEY)
    }
  })

  it('deletes a sandbox that never starts', async () => {
    const fx = fakeDaytona({ states: ['creating', 'error'] })
    await expect(provider(fx).create(OPTS)).rejects.toThrow()
    expect(fx.calls.some((c) => c.method === 'DELETE')).toBe(true)
  })

  it('deletes a sandbox that starts too slowly', async () => {
    const fx = fakeDaytona({ states: ['creating'] })
    const p = createDaytonaProvider({ apiKey: KEY, fetchImpl: fx.f, startTimeoutMs: 5, pollIntervalMs: 1, sleep: () => new Promise((r) => setTimeout(r, 3)) })
    await expect(p.create(OPTS)).rejects.toThrow()
    expect(fx.calls.some((c) => c.method === 'DELETE')).toBe(true)
  })

  it('writes files with absolute paths in batches of 40, after creating the folders', async () => {
    const fx = fakeDaytona()
    const sb = await provider(fx).create(OPTS)
    const files = Array.from({ length: 85 }, (_, i) => ({ path: `src/f${i}.ts`, content: `// ${i}` }))
    await sb.writeFiles(files)
    const exec = fx.calls.find((c) => c.url.endsWith('/process/execute'))!
    expect(String((exec.body as { command: string }).command)).toContain(`'${WORKDIR}/src'`)
    const uploads = fx.calls.filter((c) => c.url.endsWith('/files/bulk-upload'))
    expect(uploads).toHaveLength(3)
    const form = uploads[0]!.body as FormData
    expect(form.get('files[0].path')).toBe(`${WORKDIR}/src/f0.ts`)
    expect(form.get('files[39].path')).toBe(`${WORKDIR}/src/f39.ts`)
    expect(form.get('files[40].path')).toBeNull()
  })

  it('runs a command in the project folder with a time limit in seconds', async () => {
    const fx = fakeDaytona({ execResult: { exitCode: 1, result: 'error TS1' } })
    const sb = await provider(fx).create(OPTS)
    const r = await sb.exec('npm run typecheck', { timeoutMs: 120_000 })
    expect(r).toMatchObject({ exitCode: 1, stdout: 'error TS1', timedOut: false })
    const call = fx.calls.filter((c) => c.url.endsWith('/process/execute')).at(-1)!
    expect(call.body).toEqual({ command: 'npm run typecheck', cwd: WORKDIR, timeout: 120 })
  })

  it('reports a timeout when the command is cut off near its limit', async () => {
    const fx = fakeDaytona({ execResult: { exitCode: -1, result: '' }, execDelayMs: 30 })
    const sb = await provider(fx).create(OPTS)
    const r = await sb.exec('sleep 100', { timeoutMs: 20 })
    expect(r.timedOut).toBe(true)
  })

  it('reports a timeout when the sandbox does not answer at all', async () => {
    const fx = fakeDaytona()
    const slow = ((u: string | URL, i?: RequestInit) => (String(u).includes('/process/execute') ? Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' })) : fx.f(u, i))) as typeof fetch
    const sb = await createDaytonaProvider({ apiKey: KEY, fetchImpl: slow, pollIntervalMs: 1, sleep: async () => {} }).create(OPTS)
    expect(await sb.exec('x', { timeoutMs: 1000 })).toMatchObject({ timedOut: true, exitCode: -1 })
  })

  it('reads files and returns null for a missing one', async () => {
    const fx = fakeDaytona()
    const sb = await provider(fx).create(OPTS)
    expect(await sb.readFile('a.txt')).toBe('file text')
    const fx2 = fakeDaytona({ downloadStatus: 404 })
    const sb2 = await provider(fx2).create(OPTS)
    expect(await sb2.readFile('nope')).toBeNull()
  })

  it('kill deletes once, and treats "already gone" as success', async () => {
    const fx = fakeDaytona()
    const sb = await provider(fx).create(OPTS)
    await sb.kill()
    await sb.kill()
    expect(fx.calls.filter((c) => c.method === 'DELETE')).toHaveLength(1)
    const fx2 = fakeDaytona({ deleteStatus: 404 })
    const sb2 = await provider(fx2).create(OPTS)
    await expect(sb2.kill()).resolves.toBeUndefined()
  })

  it('connect re-attaches only to a started sandbox', async () => {
    const fx = fakeDaytona()
    expect((await provider(fx).connect('sbx-1')).id).toBe('sbx-1')
    const fx2 = fakeDaytona({ states: ['stopped'] })
    await expect(provider(fx2).connect('sbx-1')).rejects.toBeInstanceOf(DaytonaError)
  })
})

describe('helpers', () => {
  it('builds the sandbox-scoped toolbox address', () => {
    expect(toolboxBase({ id: 'abc', toolboxProxyUrl: 'https://p.example/toolbox/' })).toBe('https://p.example/toolbox/abc')
    expect(toolboxBase({ id: 'abc', toolboxProxyUrl: 'https://p.example/{sandboxId}' })).toBe('https://p.example/abc')
    expect(() => toolboxBase({ id: 'abc' })).toThrow()
  })
  it('quotes shell paths', () => {
    expect(shellQuote("a'b")).toBe(`'a'\\''b'`)
  })
  it('selects the provider from the environment', () => {
    expect(selectProvider({}).name).toBe('unavailable')
    expect(selectProvider({ DAYTONA_API_KEY: '  ' }).name).toBe('unavailable')
    expect(selectProvider({ DAYTONA_API_KEY: KEY }).name).toBe('daytona')
    expect(isSandboxReady({})).toBe(false)
    expect(isSandboxReady({ DAYTONA_API_KEY: KEY })).toBe(true)
  })
  it('estimates the sandbox price from list prices', () => {
    const size = { vcpus: 2, memoryGib: 2, diskGib: 3 }
    expect(estimateSandboxUsd(3600, size)).toBeCloseTo(2 * 0.0504 + 2 * 0.0162, 6)
    expect(estimateSandboxUsd(180, size)).toBeCloseTo((2 * 0.0504 + 2 * 0.0162) / 20, 6)
    expect(estimateSandboxUsd(-5, size)).toBe(0)
    expect(estimateSandboxUsd(3600, { vcpus: 0, memoryGib: 0, diskGib: 10 })).toBeCloseTo(5 * 0.000108, 6)
  })
})
