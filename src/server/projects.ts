import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { nameFromIdea } from '~/lib/project'
import { requireUser } from './supabase'

import { LIMITS } from './config/limits'

export const MAX_ACTIVE_PROJECTS = LIMITS.projects.maxActivePerUser

export type ProjectRow = { id: string; name: string; idea: string; created_at: string; current_version_id: string | null }
export type LedgerRow = {
  id: string
  entry_type: 'grant' | 'reserve' | 'charge' | 'refund' | 'adjust'
  credits: number
  reason: string
  created_at: string
}

const ideaInput = z.object({ idea: z.string().trim().min(3).max(LIMITS.projects.maxIdeaChars) })
const idInput = z.object({ id: z.string().uuid() })

export const listProjects = createServerFn({ method: 'GET' }).handler(async (): Promise<ProjectRow[]> => {
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, idea, created_at, current_version_id')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(MAX_ACTIVE_PROJECTS)
  if (error) throw new Error('db_error')
  return (data ?? []) as ProjectRow[]
})

export const createProject = createServerFn({ method: 'POST' })
  .validator((d: unknown) => ideaInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: true; id: string } | { ok: false; code: 'limit_reached' | 'db_error' }> => {
    const { supabase } = await requireUser()
    const { count } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active')
    if ((count ?? 0) >= MAX_ACTIVE_PROJECTS) return { ok: false, code: 'limit_reached' }
    const { data: row, error } = await supabase
      .from('projects')
      .insert({ name: nameFromIdea(data.idea), idea: data.idea })
      .select('id')
      .single()
    if (error || !row) return { ok: false, code: 'db_error' }
    return { ok: true, id: row.id }
  })

export const archiveProject = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { supabase } = await requireUser()
    const { error } = await supabase.from('projects').update({ status: 'archived' }).eq('id', data.id)
    return { ok: !error }
  })

export const getCredits = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{ balance: number; entries: LedgerRow[] }> => {
    const { supabase } = await requireUser()
    const [bal, led] = await Promise.all([
      supabase.rpc('credit_balance'),
      supabase
        .from('credit_ledger')
        .select('id, entry_type, credits, reason, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    ])
    if (bal.error || led.error) throw new Error('db_error')
    return { balance: Number(bal.data ?? 0), entries: (led.data ?? []) as LedgerRow[] }
  },
)

/** Balance only, for the header chip. Returns null when it cannot be read. */
export const getBalance = createServerFn({ method: 'GET' }).handler(async (): Promise<number | null> => {
  try {
    const { supabase } = await requireUser()
    const { data, error } = await supabase.rpc('credit_balance')
    return error ? null : Number(data ?? 0)
  } catch {
    return null
  }
})
