import { describe, expect, it } from 'vitest'
import { createDaytonaProvider } from '../../src/server/sandbox/daytona'
import { baseDockerfile, baseSnapshotName, ensureBaseSnapshot, mapSnapshotState, snapshotNameFor, snapshotState } from '../../src/server/sandbox/snapshot'
import { selectProvider } from '../../src/server/sandbox/provider'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'

const pkg = (deps: Record<string, string>, name = 'a') => JSON.stringify({ name, dependencies: deps, devDependencies: { vite: '1.0.0' } })

describe('snapshot name', () => {
  it('is stable for the same package list, ignores the project name and the order, and changes with the packages', () => {
    expect(snapshotNameFor(pkg({ a: '1', b: '2' }, 'one'))).toBe(snapshotNameFor(pkg({ b: '2', a: '1' }, 'two')))
    expect(snapshotNameFor(pkg({ a: '1' }))).not.toBe(snapshotNameFor(pkg({ a: '2' })))
    expect(snapshotNameFor(pkg({ a: '1' }))).toMatch(/^gethereo-base-[0-9a-f]{8}$/)
  })
  it('the starter has one, and it does not depend on the project name', () => {
    expect(baseSnapshotName()).toMatch(/^gethereo-base-[0-9a-f]{8}$/)
    const a = getScaffoldFiles('Shop').find((f) => f.path === 'package.json')!.content
    const b = getScaffoldFiles('Cafe').find((f) => f.path === 'package.json')!.content
    expect(snapshotNameFor(a)).toBe(snapshotNameFor(b))
  })
})

describe('snapshot Dockerfile', () => {
  const d = baseDockerfile()
  it('installs the starter packages once, as the sandbox user can use them', () => {
    expect(d).toContain('FROM daytonaio/sandbox')
    expect(d).toContain('WORKDIR /home/daytona/app')
    expect(d).toContain('RUN npm install --no-audit --no-fund --ignore-scripts')
    expect(d).toContain('chown -R daytona:daytona /home/daytona')
  })
  it('carries the real package list, encoded so no character can break the file', () => {
    const b64 = /echo '([A-Za-z0-9+/=]+)' \| base64 -d/.exec(d)?.[1] ?? ''
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))) as { dependencies: Record<string, string> }
    expect(Object.keys(json.dependencies)).toContain('lucide-react')
    expect(Object.keys(json.dependencies)).toContain('react')
  })
})

describe('ensureBaseSnapshot', () => {
  const fake = (existing: { state?: string } | null) => {
    const created: Record<string, unknown>[] = []
    return { created, client: { getSnapshot: async () => existing, createSnapshot: async (b: Record<string, unknown>) => void created.push(b) } }
  }
  it('creates the snapshot when it is missing, with the right name and a Dockerfile', async () => {
    const f = fake(null)
    expect(await ensureBaseSnapshot(f.client)).toBe('building')
    expect(f.created).toHaveLength(1)
    expect(f.created[0]).toMatchObject({ name: baseSnapshotName(), cpu: 1, memory: 2, disk: 5 })
    expect((f.created[0]!.buildInfo as { dockerfileContent: string }).dockerfileContent).toContain('npm install')
  })
  it('never creates it again once it exists, whatever its state (a failure must not become a loop)', async () => {
    for (const state of ['active', 'building', 'pending', 'error', 'build_failed']) {
      const f = fake({ state })
      await ensureBaseSnapshot(f.client)
      expect(f.created).toHaveLength(0)
    }
  })
  it('maps states', async () => {
    expect(mapSnapshotState('active')).toBe('active')
    expect(mapSnapshotState('ACTIVE')).toBe('active')
    expect(mapSnapshotState('build_failed')).toBe('failed')
    expect(mapSnapshotState('error')).toBe('failed')
    expect(mapSnapshotState('building')).toBe('building')
    expect(mapSnapshotState(undefined)).toBe('building')
    expect(await snapshotState(fake(null).client)).toBe('missing')
  })
})

describe('starting a sandbox from the ready-made snapshot', () => {
  const OPTS = { ttlMs: 60_000, memoryMb: 1024, vcpus: 1, snapshot: '' }
  const server = (refuseSnapshot: boolean) => {
    const bodies: Record<string, unknown>[] = []
    const f = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url)
      const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
      if (u.endsWith('/sandbox') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>
        bodies.push(body)
        if (refuseSnapshot && body.snapshot) return json({ message: 'snapshot is not active' }, 400)
        return json({ id: 'sbx-1', state: 'creating', toolboxProxyUrl: 'https://proxy.example/toolbox' })
      }
      if (u.endsWith('/sandbox/sbx-1')) return json({ id: 'sbx-1', state: 'started', toolboxProxyUrl: 'https://proxy.example/toolbox' })
      return json({ message: 'unknown' }, 404)
    }) as typeof fetch
    return { f, bodies }
  }
  it('uses the snapshot when it works, and says so on the sandbox', async () => {
    const s = server(false)
    const sb = await createDaytonaProvider({ apiKey: 'k'.repeat(20), fetchImpl: s.f, fastSnapshot: 'gethereo-base-1234abcd', pollIntervalMs: 1, sleep: async () => {} }).create(OPTS)
    expect(s.bodies).toHaveLength(1)
    expect(s.bodies[0]).toMatchObject({ snapshot: 'gethereo-base-1234abcd' })
    expect(sb.snapshot).toBe('gethereo-base-1234abcd')
  })
  it('falls back to the normal start at once when the snapshot is not ready, so a build never waits or fails for it', async () => {
    const s = server(true)
    const sb = await createDaytonaProvider({ apiKey: 'k'.repeat(20), fetchImpl: s.f, fastSnapshot: 'gethereo-base-1234abcd', pollIntervalMs: 1, sleep: async () => {} }).create(OPTS)
    expect(s.bodies).toHaveLength(2)
    expect(s.bodies[0]).toMatchObject({ snapshot: 'gethereo-base-1234abcd' })
    expect(s.bodies[1]).not.toHaveProperty('snapshot')
    expect(sb.snapshot).toBeUndefined()
  })
  it('an explicit snapshot from the plain variable wins, and "default" switches the fast start off', async () => {
    const a = server(false)
    await createDaytonaProvider({ apiKey: 'k'.repeat(20), fetchImpl: a.f, snapshot: 'daytona-large', fastSnapshot: 'x', pollIntervalMs: 1, sleep: async () => {} }).create(OPTS)
    expect(a.bodies[0]).toMatchObject({ snapshot: 'daytona-large' })
    const b = server(false)
    await createDaytonaProvider({ apiKey: 'k'.repeat(20), fetchImpl: b.f, snapshot: 'default', pollIntervalMs: 1, sleep: async () => {} }).create(OPTS)
    expect(b.bodies[0]).not.toHaveProperty('snapshot')
  })
  it('the app asks for the fast snapshot by default', async () => {
    const s = server(false)
    const p = selectProvider({ SANDBOX_PROVIDER: 'daytona', DAYTONA_API_KEY: 'k'.repeat(20) } as never, s.f)
    await p.create(OPTS)
    expect(String(s.bodies[0]?.snapshot)).toMatch(/^gethereo-base-[0-9a-f]{8}$/)
  })
})
