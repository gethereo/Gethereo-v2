import { describe, expect, it } from 'vitest'
import { LIMITS } from '../../src/server/config/limits'
import { checkRateLimit, type RpcClient } from '../../src/server/ratelimit'

const client = (result: { data: unknown; error: unknown } | (() => never)): RpcClient & { calls: unknown[] } => {
  const calls: unknown[] = []
  return {
    calls,
    rpc: (_fn, args) => {
      calls.push(args)
      if (typeof result === 'function') result()
      return Promise.resolve(result as { data: unknown; error: unknown })
    },
  }
}

describe('checkRateLimit', () => {
  it('allows and reports what is left', async () => {
    const c = client({ data: [{ allowed: true, hits: 2, retry_after_seconds: 0 }], error: null })
    const r = await checkRateLimit(c, 'buildStart')
    expect(r).toEqual({ allowed: true, remaining: LIMITS.rate.buildStart.limit - 2 })
  })
  it('sends the configured limit and window with a snake_case bucket name', async () => {
    const c = client({ data: [{ allowed: true, hits: 1, retry_after_seconds: 0 }], error: null })
    await checkRateLimit(c, 'buildBurst')
    expect(c.calls[0]).toEqual({ p_bucket: 'build_burst', p_limit: LIMITS.rate.buildBurst.limit, p_window_seconds: LIMITS.rate.buildBurst.windowSeconds })
  })
  it('blocks with a retry time when over the limit', async () => {
    const c = client({ data: [{ allowed: false, hits: 99, retry_after_seconds: 42 }], error: null })
    expect(await checkRateLimit(c, 'buildStart')).toEqual({ allowed: false, reason: 'limited', retryAfterSeconds: 42 })
  })
  it('fails closed on a database error', async () => {
    const r = await checkRateLimit(client({ data: null, error: { message: 'down' } }), 'buildStart')
    expect(r).toMatchObject({ allowed: false, reason: 'unavailable' })
  })
  it('fails closed on a strange answer', async () => {
    expect(await checkRateLimit(client({ data: [], error: null }), 'buildStart')).toMatchObject({ allowed: false })
    expect(await checkRateLimit(client({ data: [{ allowed: 'yes' }], error: null }), 'buildStart')).toMatchObject({ allowed: false })
  })
  it('fails closed when the call throws', async () => {
    const r = await checkRateLimit(client(() => { throw new Error('network') }), 'projectCreate')
    expect(r).toMatchObject({ allowed: false, reason: 'unavailable' })
  })
})
