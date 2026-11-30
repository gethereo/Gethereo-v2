import { describe, expect, it } from 'vitest'
import { DaytonaError, HOME, WORKDIR, createDaytonaProvider, shellQuote, toolboxBase } from '../../src/server/sandbox/daytona'
import { selectProvider, isSandboxReady } from '../../src/server/sandbox/provider'
import { SandboxProviderError, SandboxUnavailableError, sandboxErrorCode, sandboxErrorDetail } from '../../src/server/sandbox/types'
import { estimateSandboxUsd } from '../../src/server/config/pricing'
import { LIMITS } from '../../src/server/config/limits'

const KEY = 'dtn_test_key_0123456789abcdef'
const OPTS = { ttlMs: LIMITS.sandbox.ttlMs, memoryMb: LIMITS.sandbox.memoryMb, vcpus: LIMITS.sandbox.vcpus, snapshot: LIMITS.sandbox.snapshot }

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

describe('Daytona snapshot choice', () => {
  const bodyOf = async (opts: { snapshot?: string }, asked: string | undefined) => {
    const fx = fakeDaytona({ states: ['started'] })
    await createDaytonaProvider({ apiKey: KEY, fetchImpl: fx.f, pollIntervalMs: 1, sleep: async () => {}, ...opts }).create({ ...OPTS, snapshot: asked })
    return fx.calls.find((c) => c.method === 'POST' && c.url.endsWith('/sandbox'))!.body as Record<string, unknown>
  }
  it('asks for no snapshot by default (Daytona default), so the sandbox has a working shell', async () => {
    expect(LIMITS.sandbox.snapshot).toBe('')
    expect(await bodyOf({}, '')).not.toHaveProperty('snapshot')
  })
  it('lets a plain variable pick a snapshot, or "default" to ask for none', async () => {
    expect(await bodyOf({ snapshot: 'daytona-large' }, '')).toMatchObject({ snapshot: 'daytona-large' })
    expect(await bodyOf({ snapshot: 'default' }, 'daytona-medium')).not.toHaveProperty('snapshot')
    expect(await bodyOf({}, 'daytona-medium')).toMatchObject({ snapshot: 'daytona-medium' })
  })
})

describe('Daytona provider', () => {
  it('creates a sandbox with hard limits, no env vars, and the key only in the Authorization header', async () => {
    const fx = fakeDaytona({ states: ['creating', 'starting', 'started'] })
    const sb = await provider(fx).create(OPTS)
    expect(sb.id).toBe('sbx-1')
    const create = fx.calls.find((c) => c.method === 'POST' && c.url.endsWith('/sandbox'))!
    expect(create.headers.authorization).toBe(`Bearer ${KEY}`)
    expect(create.body).toEqual({
      ...(LIMITS.sandbox.snapshot ? { snapshot: LIMITS.sandbox.snapshot } : {}),
      autoStopInterval: LIMITS.sandbox.autoStopMinutes, autoDeleteInterval: 0,
      ttlMinutes: Math.ceil(LIMITS.sandbox.ttlMs / 60_000), public: false, labels: { app: 'gethereo-v2' },
    })
    expect(JSON.stringify(create.body)).not.toContain(KEY)
    // Daytona rejects custom sizes unless an image is given, so we must pick a preset and send no size fields.
    expect(create.body).not.toHaveProperty('cpu')
    expect(create.body).not.toHaveProperty('memory')
    expect(create.body).not.toHaveProperty('disk')
    expect(fx.calls.filter((c) => c.url.endsWith('/sandbox/sbx-1') && c.method === 'GET').length).toBe(3)
  })

  it('keeps the real reason: status, short message, stable code, and never the key', async () => {
    const cases: [number, string][] = [[401, 'sandbox_unauthorized'], [403, 'sandbox_unauthorized'], [402, 'sandbox_quota'], [429, 'sandbox_rate_limited'], [400, 'sandbox_rejected'], [422, 'sandbox_rejected'], [500, 'sandbox_error']]
    for (const [status, code] of cases) {
      const fx = fakeDaytona({ createStatus: status })
      const err = await provider(fx).create(OPTS).catch((e: unknown) => e)
      expect(err).toBeInstanceOf(SandboxProviderError)
      expect(sandboxErrorCode(err)).toBe(code)
      expect(sandboxErrorDetail(err)).toContain(`HTTP ${status}`)
      expect(String((err as Error).message)).not.toContain(KEY)
      expect(JSON.stringify(sandboxErrorDetail(err))).not.toContain(KEY)
    }
  })

  it('includes the provider message in the detail, scrubbed', async () => {
    const f = (async (u: string | URL, i?: RequestInit) =>
      String(u).endsWith('/sandbox') && i?.method === 'POST'
        ? new Response('Cannot specify resources when using a snapshot. token=abcdefghijklmnop', { status: 400 })
        : new Response('{}', { status: 404 })) as typeof fetch
    const err = await createDaytonaProvider({ apiKey: KEY, fetchImpl: f }).create(OPTS).catch((e: unknown) => e)
    const detail = sandboxErrorDetail(err)!
    expect(detail).toContain('Cannot specify resources')
    expect(detail).not.toContain('abcdefghijklmnop')
  })

  it('a network failure becomes sandbox_network', async () => {
    const f = (async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch
    const err = await createDaytonaProvider({ apiKey: KEY, fetchImpl: f }).create(OPTS).catch((e: unknown) => e)
    expect(sandboxErrorCode(err)).toBe('sandbox_network')
  })

  it('maps start failures and timeouts to their own codes', () => {
    expect(sandboxErrorCode(new DaytonaError('start_timeout'))).toBe('sandbox_start_timeout')
    expect(sandboxErrorCode(new DaytonaError('start_failed'))).toBe('sandbox_start_failed')
    expect(sandboxErrorCode(new SandboxUnavailableError())).toBe('sandbox_unavailable')
    expect(sandboxErrorCode(new Error('weird'))).toBe('sandbox_error')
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
    // the project folder does not exist yet: the folder-creating command must not start inside it (first real run)
    expect((exec.body as { cwd: string }).cwd).toBe(HOME)
    expect((exec.body as { cwd: string }).cwd).not.toBe(WORKDIR)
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
    // by default nothing remote is used: the in-process preview build
    expect(selectProvider({}).name).toBe('browser')
    expect(selectProvider({ DAYTONA_API_KEY: KEY }).name).toBe('browser')
    expect(isSandboxReady({})).toBe(true)
    // Daytona only when asked for, and only with its key
    expect(selectProvider({ SANDBOX_PROVIDER: 'daytona' }).name).toBe('unavailable')
    expect(selectProvider({ SANDBOX_PROVIDER: 'daytona', DAYTONA_API_KEY: '  ' }).name).toBe('unavailable')
    expect(selectProvider({ SANDBOX_PROVIDER: 'Daytona', DAYTONA_API_KEY: KEY }).name).toBe('daytona')
    expect(isSandboxReady({ SANDBOX_PROVIDER: 'daytona' })).toBe(false)
    expect(isSandboxReady({ SANDBOX_PROVIDER: 'daytona', DAYTONA_API_KEY: KEY })).toBe(true)
  })
  it('estimates the sandbox price from list prices', () => {
    const size = { vcpus: 2, memoryGib: 4, diskGib: 8 }
    const perHour = 2 * 0.0504 + 4 * 0.0162 + 3 * 0.000108
    expect(estimateSandboxUsd(3600, size)).toBeCloseTo(perHour, 6)
    expect(estimateSandboxUsd(180, size)).toBeCloseTo(perHour / 20, 6)
    expect(estimateSandboxUsd(-5, size)).toBe(0)
    expect(estimateSandboxUsd(3600, { vcpus: 0, memoryGib: 0, diskGib: 10 })).toBeCloseTo(5 * 0.000108, 6)
  })
})

describe('the default fetch', () => {
  it('is called without the provider as `this` (the Workers runtime refuses that), and a network failure says which call failed', async () => {
    const original = globalThis.fetch
    let seenThis: unknown = 'unset'
    globalThis.fetch = function (this: unknown) {
      seenThis = this
      if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation')
      return Promise.resolve(new Response(JSON.stringify({ id: 's1', state: 'started' }), { status: 200 }))
    } as typeof fetch
    try {
      const { DaytonaClient } = await import('../../src/server/sandbox/daytona')
      // the way the app builds it: the global fetch is handed in (selectProvider's default)
      const { selectProvider } = await import('../../src/server/sandbox/provider')
      const provider = selectProvider({ SANDBOX_PROVIDER: 'daytona', DAYTONA_API_KEY: 'k'.repeat(20) } as never) as unknown as { client: InstanceType<typeof DaytonaClient> }
      await expect(provider.client.getSandbox('s1')).resolves.toMatchObject({ id: 's1' })
      expect(seenThis === undefined || seenThis === globalThis).toBe(true)
      const client = new DaytonaClient({ apiKey: 'k'.repeat(20), fetchImpl: globalThis.fetch })
      await expect(client.getSandbox('s1')).resolves.toMatchObject({ id: 's1' })
    } finally {
      globalThis.fetch = original
    }
  })
  it('names the failing call in the detail of a network error', async () => {
    const { DaytonaClient } = await import('../../src/server/sandbox/daytona')
    const client = new DaytonaClient({ apiKey: 'k'.repeat(20), fetchImpl: (async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch })
    await expect(client.createSandbox({ ttlMs: 60_000, autoStopMinutes: 5 } as never)).rejects.toMatchObject({ code: 'network_error', detail: expect.stringContaining('POST /api/sandbox TypeError: fetch failed') })
  })
})
