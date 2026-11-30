import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { BuildStatus } from './agent/types'
import { advanceBuild } from './builds/advance'
import { createSupabaseJobStore } from './builds/supabase-store'
import { estimateCredits } from './config/pricing'
import { createAdminClient } from './db/admin'
import { getEnv } from './env'
import { checkRateLimit } from './ratelimit'
import { isSandboxReady, selectProvider } from './sandbox/provider'
import { getScaffoldFiles } from './templates/scaffold'
import { requireUser } from './supabase'

export type BuildView = {
  id: string
  kind: 'create' | 'edit'
  status: BuildStatus
  stepIndex: number
  errorCode: string | null
  estimatedCredits: number
  reservedCredits: number
  chargedCredits: number
  refundedCredits: number
  sandboxSeconds: number
  stopRequested: boolean
  startedAt: string
  finishedAt: string | null
}
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
export type EventView = { seq: number; type: string; payload: { [key: string]: Json }; createdAt: string }

const idInput = z.object({ id: z.string().uuid() })

const BUILD_COLUMNS =
  'id, kind, status, step_index, error_code, estimated_credits, reserved_credits, charged_credits, refunded_credits, sandbox_seconds, stop_requested, started_at, finished_at'

type BuildRow = {
  id: string; kind: 'create' | 'edit'; status: BuildStatus; step_index: number; error_code: string | null
  estimated_credits: number; reserved_credits: number; charged_credits: number; refunded_credits: number
  sandbox_seconds: number; stop_requested: boolean; started_at: string; finished_at: string | null
}

function toView(r: BuildRow): BuildView {
  return {
    id: r.id, kind: r.kind, status: r.status, stepIndex: r.step_index, errorCode: r.error_code,
    estimatedCredits: r.estimated_credits, reservedCredits: r.reserved_credits, chargedCredits: r.charged_credits,
    refundedCredits: r.refunded_credits, sandboxSeconds: r.sandbox_seconds, stopRequested: r.stop_requested,
    startedAt: r.started_at, finishedAt: r.finished_at,
  }
}

/** Project page data: the project, its latest builds with events, what a build costs, and whether builds can run. */
export const getProjectPage = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }) => {
    const { supabase } = await requireUser()
    const { data: project, error } = await supabase
      .from('projects').select('id, name, idea, status, created_at').eq('id', data.id).maybeSingle()
    if (error) throw new Error('db_error')
    if (!project) return null
    const [builds, balance] = await Promise.all([
      supabase.from('builds').select(BUILD_COLUMNS).eq('project_id', data.id).order('started_at', { ascending: false }).limit(5),
      supabase.rpc('credit_balance'),
    ])
    // Until the Block 3 SQL files are applied the builds query can fail; the page still opens, with builds switched off.
    const buildsReady = !builds.error
    const list = buildsReady ? ((builds.data ?? []) as BuildRow[]).map(toView) : []
    const latest = list[0]
    let events: EventView[] = []
    if (latest) {
      const ev = await supabase.from('build_events').select('seq, type, payload, created_at')
        .eq('build_id', latest.id).order('seq', { ascending: true }).limit(400)
      events = ((ev.data ?? []) as { seq: number; type: string; payload: { [key: string]: Json }; created_at: string }[])
        .map((e) => ({ seq: e.seq, type: e.type, payload: e.payload, createdAt: e.created_at }))
    }
    return {
      project: { id: project.id as string, name: project.name as string, idea: project.idea as string, createdAt: project.created_at as string },
      builds: list,
      events,
      balance: Number(balance.data ?? 0),
      cost: estimateCredits('create'),
      canBuild: buildsReady && isSandboxReady(getEnv()) && createAdminClient() !== null,
    }
  })

export type StartResult =
  | { ok: true; buildId: string }
  | { ok: false; code: 'not_available' | 'rate_limited' | 'rate_unavailable' | 'insufficient_credits' | 'too_many_running' | 'project_not_found' | 'unknown'; retryAfterSeconds?: number }

/** Starts a build: checks limits, then creates it and reserves the credits in one database step. */
export const startBuild = createServerFn({ method: 'POST' })
  .validator((d: unknown) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<StartResult> => {
    const { supabase, userId } = await requireUser()
    const admin = createAdminClient()
    if (!admin || !isSandboxReady(getEnv())) return { ok: false, code: 'not_available' }

    for (const bucket of ['buildBurst', 'buildStart'] as const) {
      const d = await checkRateLimit(supabase, bucket)
      if (!d.allowed) {
        return { ok: false, code: d.reason === 'limited' ? 'rate_limited' : 'rate_unavailable', retryAfterSeconds: d.retryAfterSeconds }
      }
    }

    const { data: id, error } = await admin.rpc('server_start_build', {
      p_user: userId, p_project: data.projectId, p_kind: 'create', p_prompt: 'starter build', p_credits: estimateCredits('create'),
    })
    if (error || typeof id !== 'string') {
      const msg = String((error as { message?: string } | null)?.message ?? '')
      if (msg.includes('insufficient_credits')) return { ok: false, code: 'insufficient_credits' }
      if (msg.includes('too_many_running')) return { ok: false, code: 'too_many_running' }
      if (msg.includes('project_not_found')) return { ok: false, code: 'project_not_found' }
      return { ok: false, code: 'unknown' }
    }
    return { ok: true, buildId: id }
  })

/** One small step forward. The page calls this every few seconds while a build runs. */
export const advanceProjectBuild = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ state: 'idle' | 'progress' | 'done' }> => {
    const { supabase } = await requireUser()
    // The user's own client can only see their own builds (row level security).
    const { data: own } = await supabase.from('builds').select('id').eq('id', data.id).maybeSingle()
    if (!own) return { state: 'idle' }
    const admin = createAdminClient()
    if (!admin) return { state: 'idle' }
    const result = await advanceBuild(
      {
        provider: selectProvider(getEnv()),
        store: createSupabaseJobStore(admin),
        files: async (rec) => {
          const { data: p } = await admin.from('projects').select('name').eq('id', rec.projectId).maybeSingle()
          return getScaffoldFiles((p as { name?: string } | null)?.name ?? 'my-app')
        },
      },
      data.id,
    )
    return { state: result.state }
  })

export const stopBuild = createServerFn({ method: 'POST' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { supabase } = await requireUser()
    const { data: ok, error } = await supabase.rpc('request_build_stop', { p_build: data.id })
    return { ok: !error && ok === true }
  })

/** Live view of one build for the timeline. */
export const getBuildLive = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }) => {
    const { supabase } = await requireUser()
    const [b, ev, bal] = await Promise.all([
      supabase.from('builds').select(BUILD_COLUMNS).eq('id', data.id).maybeSingle(),
      supabase.from('build_events').select('seq, type, payload, created_at').eq('build_id', data.id).order('seq', { ascending: true }).limit(400),
      supabase.rpc('credit_balance'),
    ])
    if (b.error || !b.data) return null
    return {
      build: toView(b.data as BuildRow),
      events: ((ev.data ?? []) as { seq: number; type: string; payload: { [key: string]: Json }; created_at: string }[])
        .map((e): EventView => ({ seq: e.seq, type: e.type, payload: e.payload, createdAt: e.created_at })),
      balance: Number(bal.data ?? 0),
    }
  })
