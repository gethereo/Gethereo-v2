import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseJobStore } from '../../src/server/builds/supabase-store'
import { createAdminClient } from '../../src/server/db/admin'

/** Records what the store asks the database to do. */
function fakeDb(rpcResult: { data: unknown; error: unknown } = { data: null, error: null }) {
  const calls: { fn: string; args: unknown }[] = []
  const updates: { values: unknown; id: unknown }[] = []
  const db = {
    rpc: async (fn: string, args: unknown) => (calls.push({ fn, args }), rpcResult),
    from: (_t: string) => ({ update: (values: unknown) => ({ eq: async (_c: string, id: unknown) => (updates.push({ values, id }), { error: null }) }) }),
  } as unknown as SupabaseClient
  return { db, calls, updates }
}

describe('createSupabaseJobStore', () => {
  it('claims through the server function and maps the row', async () => {
    const row = { id: 'b', user_id: 'u', project_id: 'p', kind: 'create', status: 'queued', step_index: 1, sandbox_id: 's', reserved_credits: 2, started_at: '2026-01-01T00:00:00Z', stop_requested: true }
    const { db, calls } = fakeDb({ data: [row], error: null })
    const rec = await createSupabaseJobStore(db).claim('b', 240)
    expect(calls[0]).toEqual({ fn: 'server_claim_build', args: { p_build: 'b', p_lease_seconds: 240 } })
    expect(rec).toMatchObject({ id: 'b', userId: 'u', stepIndex: 1, sandboxId: 's', stopRequested: true, startedAt: Date.parse('2026-01-01T00:00:00Z') })
  })
  it('returns null when nothing can be claimed', async () => {
    expect(await createSupabaseJobStore(fakeDb({ data: [], error: null }).db).claim('b', 10)).toBeNull()
  })
  it('settles through the server function with the final status', async () => {
    const { db, calls } = fakeDb()
    await createSupabaseJobStore(db).settle('b', { finalStatus: 'failed', actualCredits: 0, errorCode: 'x', sandboxSeconds: 5, breakdown: { a: 1 } })
    expect(calls[0]).toEqual({ fn: 'server_settle_build', args: { p_build: 'b', p_actual: 0, p_succeeded: false, p_final_status: 'failed', p_error_code: 'x', p_sandbox_seconds: 5, p_breakdown: { a: 1 } } })
  })
  it('release clears the lease, progress updates keep it', async () => {
    const { db, updates } = fakeDb()
    const s = createSupabaseJobStore(db)
    await s.update('b', { stepIndex: 2 }, true)
    await s.update('b', { status: 'checking' }, false)
    expect(updates[0]?.values).toMatchObject({ step_index: 2, lease_until: null })
    expect(updates[1]?.values).not.toHaveProperty('lease_until')
    expect(updates[1]?.values).toMatchObject({ status: 'checking' })
  })
  it('turns database errors into plain errors without details', async () => {
    const { db } = fakeDb({ data: null, error: { message: 'secret detail' } })
    await expect(createSupabaseJobStore(db).claim('b', 10)).rejects.toThrow('claim_failed')
    await expect(createSupabaseJobStore(db).settle('b', { finalStatus: 'failed', actualCredits: 0, sandboxSeconds: 0, breakdown: {} })).rejects.toThrow('settle_failed')
  })
})

describe('createAdminClient', () => {
  it('needs both the URL and the secret key', () => {
    expect(createAdminClient({})).toBeNull()
    expect(createAdminClient({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a' })).toBeNull()
    expect(createAdminClient({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SECRET_KEY: 'k' })).not.toBeNull()
  })
})
