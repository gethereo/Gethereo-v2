import { afterEach, describe, expect, it, vi } from 'vitest'
import { runKeepalive } from '../../src/server/keepalive'
import { getSupabaseConfig } from '../../src/server/env'

const env = { SUPABASE_URL: 'https://example-project.supabase.co/', SUPABASE_ANON_KEY: 'public-key-for-tests' }

afterEach(() => vi.restoreAllMocks())

describe('getSupabaseConfig', () => {
  it('returns null when anything is missing', () => {
    expect(getSupabaseConfig({})).toBeNull()
    expect(getSupabaseConfig({ SUPABASE_URL: env.SUPABASE_URL })).toBeNull()
    expect(getSupabaseConfig({ SUPABASE_ANON_KEY: 'x' })).toBeNull()
  })
  it('rejects non-https and invalid urls (except localhost for tests)', () => {
    expect(getSupabaseConfig({ ...env, SUPABASE_URL: 'http://evil.example' })).toBeNull()
    expect(getSupabaseConfig({ ...env, SUPABASE_URL: 'not a url' })).toBeNull()
    expect(getSupabaseConfig({ ...env, SUPABASE_URL: 'http://localhost:9999' })).not.toBeNull()
  })
  it('trims the trailing slash', () => {
    expect(getSupabaseConfig(env)?.url).toBe('https://example-project.supabase.co')
  })
})

describe('runKeepalive', () => {
  it('succeeds when one heartbeat row comes back, and logs ok', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const fetchImpl = vi.fn(async () => new Response('[{"id":1}]', { status: 200 })) as unknown as typeof fetch
    const r = await runKeepalive(env, fetchImpl)
    expect(r.ok).toBe(true)
    expect(log).toHaveBeenCalledWith('keepalive ok', expect.any(String))
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://example-project.supabase.co/rest/v1/app_heartbeat?select=id&limit=1')
    expect((init.headers as Record<string, string>).apikey).toBe(env.SUPABASE_ANON_KEY)
  })
  it('reports FAILED with the status and never prints the key', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchImpl = (async () => new Response('nope', { status: 401 })) as unknown as typeof fetch
    const r = await runKeepalive(env, fetchImpl)
    expect(r).toMatchObject({ ok: false, status: 401, reason: 'http_401' })
    expect(err).toHaveBeenCalledWith('keepalive FAILED', expect.stringContaining('http_401'))
    expect(JSON.stringify(err.mock.calls)).not.toContain(env.SUPABASE_ANON_KEY)
  })
  it('fails when the heartbeat row is missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchImpl = (async () => new Response('[]', { status: 200 })) as unknown as typeof fetch
    expect((await runKeepalive(env, fetchImpl)).reason).toBe('heartbeat_row_missing')
  })
  it('does not throw on network errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchImpl = (async () => { throw new TypeError('boom') }) as unknown as typeof fetch
    expect(await runKeepalive(env, fetchImpl)).toMatchObject({ ok: false, reason: 'network_error' })
  })
  it('fails clearly when Supabase is not configured', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await runKeepalive({})
    expect(r.reason).toBe('supabase_not_configured')
    expect(err).toHaveBeenCalled()
  })
})
