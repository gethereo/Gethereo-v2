import { describe, expect, it } from 'vitest'
import { messageRows } from '../../src/server/chat-rows'

const base = { projectId: 'p', userId: 'u', message: 'hi', reply: 'hello', action: null, usage: { promptTokens: 120.4, completionTokens: 40, costUsd: 0.0001 } }

describe('messageRows', () => {
  it('gives both rows exactly the same columns, so a bulk insert never writes NULL into a NOT NULL column', () => {
    const [a, b] = messageRows(base)
    expect(Object.keys(a!).sort()).toEqual(Object.keys(b!).sort())
    for (const row of [a!, b!]) for (const k of ['tokens_in', 'tokens_out', 'model_cost_usd'] as const) expect(typeof row[k]).toBe('number')
  })
  it('writes the person row first with zero cost, and the usage on the assistant row only', () => {
    const [a, b] = messageRows(base)
    expect(a).toMatchObject({ role: 'user', content: 'hi', tokens_in: 0, model_cost_usd: 0, action: null })
    expect(b).toMatchObject({ role: 'assistant', content: 'hello', tokens_in: 120, tokens_out: 40, model_cost_usd: 0.0001 })
  })
  it('never writes a negative, fractional or non-numeric usage', () => {
    const [, b] = messageRows({ ...base, usage: { promptTokens: -5, completionTokens: 2.6, costUsd: Number.NaN } })
    expect(b).toMatchObject({ tokens_in: 0, tokens_out: 3, model_cost_usd: 0 })
  })
  it('carries a proposed action on the assistant row', () => {
    const action = { type: 'choices' as const, options: ['a', 'b'], state: 'pending' as const }
    expect(messageRows({ ...base, action })[1]?.action).toEqual(action)
  })
})
