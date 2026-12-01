import { describe, expect, it } from 'vitest'
import { driveBuild } from '../../src/server/watchdog'
import { CHECKS } from '../../src/server/sandbox/checks'
import { FakeSandbox, fakeProvider } from '../support/fakes'
import { MemoryJobStore } from '../support/memory-job-store'

function setup() {
  let t = 1_000_000
  const now = () => (t += 1000)
  const store = new MemoryJobStore({}, now)
  const deps = { provider: fakeProvider(new FakeSandbox()), store, files: async () => [{ path: 'package.json', content: '{}' }], now }
  return { store, deps, now }
}

describe('driveBuild (a build that no browser is advancing)', () => {
  it('runs a build from start to its saved version in one background run', async () => {
    const s = setup()
    expect(await driveBuild(s.deps, 'b1', { now: s.now })).toBe('done')
    expect(s.store.settled).toHaveLength(1)
    expect(s.store.settled[0]).toMatchObject({ finalStatus: 'succeeded' })
  })
  it('stops at its step cap instead of looping for ever', async () => {
    const s = setup()
    expect(await driveBuild(s.deps, 'b1', { maxSteps: 2, now: s.now })).toBe('capped')
    expect(s.store.settled).toHaveLength(0)
    expect(CHECKS.length).toBeGreaterThan(2)
  })
})
