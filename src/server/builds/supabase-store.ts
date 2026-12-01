import type { SupabaseClient } from '@supabase/supabase-js'
import type { BuildStatus } from '../agent/types'
import type { SandboxFile } from '../sandbox/types'
import type { BuildRecord, JobStore, SettleArgs } from './types'

interface BuildRow {
  id: string
  user_id: string
  project_id: string
  kind: 'create' | 'edit'
  mode: 'starter' | 'ai'
  prompt: string
  fix_round: number
  tokens_in: number
  tokens_out: number
  model_cost_usd: number | string
  status: BuildStatus
  step_index: number
  sandbox_id: string | null
  reserved_credits: number
  started_at: string
  stop_requested: boolean
}

function toRecord(r: BuildRow): BuildRecord {
  return {
    id: r.id, userId: r.user_id, projectId: r.project_id, kind: r.kind, mode: r.mode, prompt: r.prompt, fixRound: r.fix_round,
    tokensIn: r.tokens_in, tokensOut: r.tokens_out, modelCostUsd: Number(r.model_cost_usd), status: r.status,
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
    async extendLease(buildId, leaseSeconds) {
      const { error } = await db.from('builds').update({ lease_until: new Date(Date.now() + leaseSeconds * 1000).toISOString() }).eq('id', buildId)
      if (error) throw new Error('lease_failed')
    },
    async update(buildId, patch, release) {
      const values: Record<string, unknown> = { last_progress_at: new Date().toISOString() }
      if (patch.status) values.status = patch.status
      if (patch.stepIndex !== undefined) values.step_index = patch.stepIndex
      if (patch.sandboxId) values.sandbox_id = patch.sandboxId
      if (patch.fixRound !== undefined) values.fix_round = patch.fixRound
      if (release) values.lease_until = null
      const { error } = await db.from('builds').update(values).eq('id', buildId)
      if (error) throw new Error('update_failed')
    },
    async loadArtifacts(buildId) {
      const { data, error } = await db.from('build_artifacts').select('spec, files').eq('build_id', buildId).maybeSingle()
      if (error) throw new Error('artifacts_failed')
      const row = data as { spec: unknown; files: SandboxFile[] | null } | null
      return { spec: row?.spec ?? null, files: row?.files ?? null }
    },
    async saveArtifacts(buildId, userId, data) {
      const now = new Date().toISOString()
      const existing = await db.from('build_artifacts').select('build_id').eq('build_id', buildId).maybeSingle()
      if (existing.error) throw new Error('artifacts_failed')
      const values: Record<string, unknown> = { updated_at: now }
      if (data.spec !== undefined) values.spec = data.spec
      if (data.files !== undefined) values.files = data.files
      const res = existing.data
        ? await db.from('build_artifacts').update(values).eq('build_id', buildId)
        : await db.from('build_artifacts').insert({ build_id: buildId, user_id: userId, ...values })
      if (res.error) throw new Error('artifacts_failed')
    },
    async loadCurrentFiles(projectId) {
      const proj = await db.from('projects').select('current_version_id').eq('id', projectId).maybeSingle()
      const vid = (proj.data as { current_version_id: string | null } | null)?.current_version_id
      if (proj.error || !vid) return null
      const v = await db.from('versions').select('files').eq('id', vid).maybeSingle()
      return ((v.data as { files: SandboxFile[] | null } | null)?.files ?? null)
    },
    async savePreview(buildId, html) {
      const { error } = await db.from('build_artifacts').update({ preview_html: html, updated_at: new Date().toISOString() }).eq('build_id', buildId)
      if (error) throw new Error('preview_failed')
    },
    async saveUsage(buildId, usage) {
      const { error } = await db.from('builds').update({ tokens_in: usage.tokensIn, tokens_out: usage.tokensOut, model_cost_usd: usage.modelCostUsd }).eq('id', buildId)
      if (error) throw new Error('usage_failed')
    },
    async createVersion(buildId, summary) {
      const { data, error } = await db.rpc('server_create_version', { p_build: buildId, p_summary: summary })
      if (error || typeof data !== 'number') throw new Error('version_failed')
      return data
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
