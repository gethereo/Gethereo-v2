import { exportFiles } from './connect'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { BuildStatus } from './agent/types'
import { advanceBuild } from './builds/advance'
import { buildAdvanceDeps, isAiReady } from './builds/deps'
import { toMessageView, type ChatAction } from './chat'
import { LIMITS } from './config/limits'
import { PRICES } from './config/pricing'
import { createAdminClient } from './db/admin'
import { getEnv } from './env'
import { checkRateLimit } from './ratelimit'
import { isSandboxReady } from './sandbox/provider'
import { requireUser } from './supabase'

export type BuildView = {
  id: string
  kind: 'create' | 'edit'
  mode: 'starter' | 'ai'
  prompt: string
  status: BuildStatus
  stepIndex: number
  fixRound: number
  errorCode: string | null
  estimatedCredits: number
  reservedCredits: number
  chargedCredits: number
  refundedCredits: number
  sandboxSeconds: number
  tokensIn: number
  tokensOut: number
  stopRequested: boolean
  startedAt: string
  finishedAt: string | null
}
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
export type EventView = { seq: number; type: string; payload: { [key: string]: Json }; createdAt: string }
export type VersionView = { id: string; number: number; summary: string | null; createdAt: string; fileCount: number }
export type FileView = { path: string; content: string }

const idInput = z.object({ id: z.string().uuid() })

const COLUMNS =
  'id, kind, mode, prompt, status, step_index, fix_round, error_code, estimated_credits, reserved_credits, charged_credits, refunded_credits, sandbox_seconds, tokens_in, tokens_out, stop_requested, started_at, finished_at'

type BuildRow = {
  id: string; kind: 'create' | 'edit'; mode: 'starter' | 'ai'; prompt: string; status: BuildStatus; step_index: number
  fix_round: number; error_code: string | null; estimated_credits: number; reserved_credits: number
  charged_credits: number; refunded_credits: number; sandbox_seconds: number; tokens_in: number; tokens_out: number; stop_requested: boolean
  started_at: string; finished_at: string | null
}

function toView(r: BuildRow): BuildView {
  return {
    id: r.id, kind: r.kind, mode: r.mode ?? 'starter', prompt: r.prompt ?? '', status: r.status, stepIndex: r.step_index,
    fixRound: r.fix_round ?? 0, errorCode: r.error_code, estimatedCredits: r.estimated_credits, reservedCredits: r.reserved_credits,
    chargedCredits: r.charged_credits, refundedCredits: r.refunded_credits, sandboxSeconds: r.sandbox_seconds,
    tokensIn: r.tokens_in ?? 0, tokensOut: r.tokens_out ?? 0,
    stopRequested: r.stop_requested, startedAt: r.started_at, finishedAt: r.finished_at,
  }
}

/** Project page data: the project, its builds and versions, what things cost, and what can run right now. */
export const getProjectPage = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }) => {
    const { supabase } = await requireUser()
    const { data: project, error } = await supabase
      .from('projects').select('id, name, idea, status, created_at').eq('id', data.id).maybeSingle()
    if (error) throw new Error('db_error')
    if (!project) return null
    const [builds, balance, versions, msgs] = await Promise.all([
      supabase.from('builds').select(COLUMNS).eq('project_id', data.id).order('started_at', { ascending: false }).limit(20),
      supabase.rpc('credit_balance'),
      supabase.from('versions').select('id, number, summary, created_at, files_manifest').eq('project_id', data.id).order('number', { ascending: false }).limit(50),
      supabase.from('messages').select('id, role, content, action, created_at').eq('project_id', data.id).order('created_at', { ascending: true }).limit(200),
    ])
    // Until the newest SQL file is applied these queries can fail; the page still opens, with builds paused.
    const dbReady = !builds.error && !versions.error
    const list = dbReady ? ((builds.data ?? []) as BuildRow[]).map(toView) : []
    const latest = list[0]
    let events: EventView[] = []
    if (latest) {
      const ev = await supabase.from('build_events').select('seq, type, payload, created_at')
        .eq('build_id', latest.id).order('seq', { ascending: true }).limit(400)
      events = ((ev.data ?? []) as { seq: number; type: string; payload: { [key: string]: Json }; created_at: string }[])
        .map((e) => ({ seq: e.seq, type: e.type, payload: e.payload, createdAt: e.created_at }))
    }
    const env = getEnv()
    return {
      project: { id: project.id as string, name: project.name as string, idea: project.idea as string, createdAt: project.created_at as string },
      builds: list,
      events,
      versions: dbReady
        ? ((versions.data ?? []) as { id: string; number: number; summary: string | null; created_at: string; files_manifest: unknown[] | null }[]).map(
            (v): VersionView => ({ id: v.id, number: v.number, summary: v.summary, createdAt: v.created_at, fileCount: Array.isArray(v.files_manifest) ? v.files_manifest.length : 0 }),
          )
        : [],
      messages: msgs.error ? [] : ((msgs.data ?? []) as Parameters<typeof toMessageView>[0][]).map(toMessageView),
      chatReady: !msgs.error && dbReady && isAiReady(env) && createAdminClient() !== null,
      balance: Number(balance.data ?? 0),
      costs: { create: PRICES.create, edit: PRICES.edit },
      dbReady,
      aiReady: isAiReady(env),
      canBuild: dbReady && isSandboxReady(env) && createAdminClient() !== null,
    }
  })

export type StartResult =
  | { ok: true; buildId: string }
  | { ok: false; code: 'not_available' | 'rate_limited' | 'rate_unavailable' | 'insufficient_credits' | 'too_many_running' | 'project_not_found' | 'no_version' | 'unknown'; retryAfterSeconds?: number }

/**
 * Starts a build. Without a request it builds the project from its idea (AI when a model key exists,
 * otherwise the starter project). With a request it edits the current version. Limits are checked first,
 * then the build is created and the credits reserved in one database step.
 */
export const startBuild = createServerFn({ method: 'POST' })
  .validator((d: unknown) =>
    z.object({
      projectId: z.string().uuid(),
      request: z.string().trim().min(3).max(LIMITS.ai.maxIdeaChars).optional(),
      /** A proposal the person confirmed in the chat; its brief becomes the build request. */
      messageId: z.string().uuid().optional(),
    }).parse(d),
  )
  .handler(async ({ data }): Promise<StartResult> => {
    const { supabase, userId } = await requireUser()
    const env = getEnv()
    const admin = createAdminClient()
    if (!admin || !isSandboxReady(env)) return { ok: false, code: 'not_available' }
    const ai = isAiReady(env)
    if (data.request && !ai) return { ok: false, code: 'not_available' }

    for (const bucket of ['buildBurst', 'buildStart'] as const) {
      const d = await checkRateLimit(supabase, bucket)
      if (!d.allowed) {
        return { ok: false, code: d.reason === 'limited' ? 'rate_limited' : 'rate_unavailable', retryAfterSeconds: d.retryAfterSeconds }
      }
    }

    let request = data.request
    let fromAction: ChatAction | null = null
    if (data.messageId) {
      // Only a pending proposal in THIS project, visible to this user, can start a build.
      const { data: m } = await supabase.from('messages').select('project_id, action').eq('id', data.messageId).maybeSingle()
      const row = m as { project_id: string; action: ChatAction | null } | null
      if (!row || row.project_id !== data.projectId || !row.action || row.action.type !== 'build' || row.action.state !== 'pending') {
        return { ok: false, code: 'unknown' }
      }
      fromAction = row.action
    }
    let prompt = 'starter build'
    let kind: 'create' | 'edit' = 'create'
    if (fromAction?.kind === 'edit') {
      request = fromAction.brief
    }
    if (request) {
      prompt = request
      kind = 'edit'
    } else if (ai) {
      const { data: p } = await supabase.from('projects').select('idea').eq('id', data.projectId).maybeSingle()
      const idea = (p as { idea?: string } | null)?.idea ?? ''
      if (!idea) return { ok: false, code: 'project_not_found' }
      // A first build can carry details agreed in the chat.
      prompt = fromAction ? `${idea.slice(0, 1000)}\n\n${fromAction.brief.slice(0, 1000)}` : idea
    }
    const { data: id, error } = await admin.rpc('server_start_build', {
      p_user: userId, p_project: data.projectId, p_kind: kind, p_mode: ai ? 'ai' : 'starter', p_prompt: prompt, p_credits: PRICES[kind],
    })
    if (error || typeof id !== 'string') {
      const msg = String((error as { message?: string } | null)?.message ?? '')
      if (msg.includes('insufficient_credits')) return { ok: false, code: 'insufficient_credits' }
      if (msg.includes('too_many_running')) return { ok: false, code: 'too_many_running' }
      if (msg.includes('project_not_found')) return { ok: false, code: 'project_not_found' }
      if (msg.includes('no_version')) return { ok: false, code: 'no_version' }
      return { ok: false, code: 'unknown' }
    }
    if (data.messageId && fromAction) {
      // Remember which build the proposal became, so the card cannot be used twice.
      await admin.from('messages').update({ action: { ...fromAction, state: 'started', buildId: id } }).eq('id', data.messageId)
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
    const deps = buildAdvanceDeps(getEnv(), admin)
    let result = await advanceBuild(deps, data.id)
    // The checks are quick (they run in this same process), so they follow each other in ONE call instead of waiting
    // for the next poll: a small edit no longer pays 2.5 seconds per check step. Model calls keep their own calls.
    for (let i = 0; i < 8 && result.state === 'progress' && (result.status === 'building' || result.status === 'checking'); i++) {
      result = await advanceBuild(deps, data.id)
    }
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
      supabase.from('builds').select(COLUMNS).eq('id', data.id).maybeSingle(),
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

/** The files of one version, for the code view and the zip download. Only the owner can read them. */
export const getVersionFiles = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ number: number; files: FileView[] } | null> => {
    const { supabase } = await requireUser()
    const { data: v, error } = await supabase.from('versions').select('number, files, project_id').eq('id', data.id).maybeSingle()
    if (error || !v) return null
    const files = Array.isArray((v as { files: unknown }).files) ? ((v as { files: FileView[] }).files) : []
    const clean = files.filter((f) => typeof f?.path === 'string' && typeof f?.content === 'string')
    // the zip carries the person's own Supabase address, public key and VITE_ variables, when they set them
    return { number: (v as { number: number }).number, files: await exportFiles(supabase, (v as { project_id: string }).project_id, clean, true) }
  })

/** The captured preview page of one version. Only its owner can read it (row level security). */
export const getVersionPreview = createServerFn({ method: 'GET' })
  .validator((d: unknown) => idInput.parse(d))
  .handler(async ({ data }): Promise<{ number: number; html: string | null } | null> => {
    const { supabase } = await requireUser()
    const { data: v, error } = await supabase.from('versions').select('number, preview_html').eq('id', data.id).maybeSingle()
    if (error || !v) return null
    const row = v as { number: number; preview_html: string | null }
    return { number: row.number, html: row.preview_html }
  })
