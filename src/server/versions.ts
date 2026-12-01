import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { createAdminClient } from './db/admin'
import { checkRateLimit } from './ratelimit'
import { requireUser } from './supabase'

/**
 * Instant rollback: an older version becomes the newest one again (a copy, so history stays intact).
 * No model call and no credits. The database function checks that the version belongs to the caller.
 */
export const restoreVersion = createServerFn({ method: 'POST' })
  .validator((d: unknown) => z.object({ versionId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true; number: number } | { ok: false; code: 'rate_limited' | 'not_found' | 'failed' }> => {
    const { supabase, userId } = await requireUser()
    const limit = await checkRateLimit(supabase, 'restore')
    if (!limit.allowed) return { ok: false, code: 'rate_limited' }
    const { data: own } = await supabase.from('versions').select('id').eq('id', data.versionId).maybeSingle()
    const admin = createAdminClient()
    if (!own || !admin) return { ok: false, code: own ? 'failed' : 'not_found' }
    const { data: num, error } = await admin.rpc('server_restore_version', { p_version: data.versionId, p_user: userId })
    return error || typeof num !== 'number' ? { ok: false, code: 'failed' } : { ok: true, number: num }
  })
