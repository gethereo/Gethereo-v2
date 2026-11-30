import { describe, expect, it } from 'vitest'
import { createEventWriter } from '../../src/server/agent/events'
import { LIMITS } from '../../src/server/config/limits'
import { MemoryStore } from '../support/fakes'

describe('createEventWriter', () => {
  it('stops writing after the per-build event cap', async () => {
    const store = new MemoryStore()
    const write = createEventWriter(store)
    for (let i = 0; i < LIMITS.output.maxEventsPerBuild + 50; i++) await write({ type: 'log', payload: { i } })
    expect(store.events).toHaveLength(LIMITS.output.maxEventsPerBuild)
  })
  it('scrubs nested secrets', async () => {
    const store = new MemoryStore()
    await createEventWriter(store)({ type: 'log', payload: { a: { b: ['password=abcdefghijk'] } } })
    expect(JSON.stringify(store.events)).not.toContain('abcdefghijk')
  })
  it('shrinks oversized payloads', async () => {
    const store = new MemoryStore()
    await createEventWriter(store)({ type: 'check', payload: { id: 'build', ok: false, log: 'x'.repeat(100_000) } })
    const size = new TextEncoder().encode(JSON.stringify(store.events[0]?.payload)).length
    expect(size).toBeLessThanOrEqual(LIMITS.output.maxEventPayloadBytes)
    expect(store.events[0]?.payload.truncated).toBe(true)
  })
})
