import type { SupabaseClient } from '@supabase/supabase-js'
import type { BuildStatus } from '../agent/types'
import type { BuildRecord, JobStore, SettleArgs } from './types'

interface BuildRow {
  id: string
  user_id: string
  project_id: string
  kind: 'create' | 'edit'
  status: BuildStatus
  step_index: number
  sandbox_id: string | null
  reserved_credits: number
  started_at: string
  stop_requested: boolean
}

function toRecord(r: BuildRow): BuildRecord {
  return {
    id: r.id, userId: r.user_id, projectId: r.project_id, kind: r.kind, status: r.status,
    stepIndex: r.step_index, sandboxId: r.sandbox_id, reservedCredits: r.reserved_credits,
    startedAt: new Date(r.started_at).getTime(), stopRequested: r.stop_requested,
  }
}

/** The database-backed build store. Uses only the named functions and column grants from migration 0004. */
export function createSupabaseJobStore(db: SupabaseClient): JobStore {
  return {
    async claim(buildId, leaseSeconds) {
      const { data, error } = await db.rpc('server_claim_build', { p_build: buildId, p_lease_seconds: leaseSeconds })
      if (error) throw new Error('claim_failed')
      const row = (Array.isArray(data) ? data[0] : data) as BuildRow | undefined
      return row ? toRecord(row) : null
    },
    async update(buildId, patch, release) {
      const values: Record<string, unknown> = { last_progress_at: new Date().toISOString() }
      if (patch.status) values.status = patch.status
      if (patch.stepIndex !== undefined) values.step_index = patch.stepIndex
      if (patch.sandboxId) values.sandbox_id = patch.sandboxId
      if (release) values.lease_until = null
      const { error } = await db.from('builds').update(values).eq('id', buildId)
      if (error) throw new Error('update_failed')
    },
    async appendEvent(buildId, type, payload) {
      const { error } = await db.rpc('server_append_event', { p_build: buildId, p_type: type, p_payload: payload })
      if (error) throw new Error('event_failed')
    },
    async settle(buildId, args: SettleArgs) {
      const { error } = await db.rpc('server_settle_build', {
        p_build: buildId,
        p_actual: args.actualCredits,
        p_succeeded: args.finalStatus === 'succeeded',
        p_final_status: args.finalStatus,
        p_error_code: args.errorCode ?? null,
        p_sandbox_seconds: args.sandboxSeconds,
        p_breakdown: args.breakdown,
      })
      if (error) throw new Error('settle_failed')
    },
    async findStale(idleSeconds, limit) {
      const { data, error } = await db.rpc('server_find_stale_builds', { p_idle_seconds: idleSeconds, p_limit: limit })
      if (error) throw new Error('stale_failed')
      return ((data ?? []) as string[]).map(String)
    },
  }
}
