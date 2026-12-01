import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { isPlatformQuestion } from '~/lib/intent'
import { chatTurn, describeLastBuild } from './ai/chat'
import { AiError } from './ai/openrouter'
import { createAi } from './builds/deps'
import { LIMITS } from './config/limits'
import { messageRows } from './chat-rows'
import { createAdminClient } from './db/admin'
import { getEnv } from './env'
import { checkRateLimit } from './ratelimit'
import { safeLog } from './scrub'
import type { SandboxFile } from './sandbox/types'
import { requireUser } from './supabase'

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
export type ChatAction =
  | { type: 'build'; kind: 'create' | 'edit'; brief: string; state: 'pending' | 'started' | 'dismissed'; buildId?: string }
  /** Clickable answers to a question the assistant asked. Choosing one just sends it as the person's next message. */
  | { type: 'choices'; options: string[]; state: 'pending' }
export type MessageView = { id: string; role: 'user' | 'assistant'; content: string; createdAt: string; action: ChatAction | null }

export type SendResult =
  | { ok: true; messages: MessageView[] }
  | { ok: false; code: 'not_available' | 'rate_limited' | 'rate_unavailable' | 'conversation_full' | 'project_not_found' | 'ai_failed'; retryAfterSeconds?: number; detail?: string }

const MESSAGE_COLUMNS = 'id, role, content, action, created_at'
type MessageRow = { id: string; role: 'user' | 'assistant'; content: string; action: ChatAction | null; created_at: string }
export const toMessageView = (r: MessageRow): MessageView => ({ id: r.id, role: r.role, content: r.content, createdAt: r.created_at, action: r.action ?? null })

/**
 * One chat turn. The assistant decides whether the person is asking something or wants the project built or
 * changed. A build is only ever PROPOSED here (stored as an action card); the person confirms it with a button
 * that shows the cost, and only that button starts a build.
 */
export type Extras = { images?: string[]; document?: { name: string; text: string } }

async function runTurn(projectId: string, text: string, opening: boolean, extras: Extras = {}): Promise<SendResult> {
  const { supabase, userId } = await requireUser()
  const env = getEnv()
  const admin = createAdminClient()
  const ai = createAi(env)
  if (!admin || !ai) return { ok: false, code: 'not_available' }

  for (const bucket of ['chatBurst', 'chatMessage'] as const) {
    const d = await checkRateLimit(supabase, bucket)
    if (!d.allowed) return { ok: false, code: d.reason === 'limited' ? 'rate_limited' : 'rate_unavailable', retryAfterSeconds: d.retryAfterSeconds }
  }

  // a picture goes to a vision model, which costs us money, so it has its own, tighter limit
  if (extras.images?.length) {
    const d = await checkRateLimit(supabase, 'chatImage')
    if (!d.allowed) return { ok: false, code: d.reason === 'limited' ? 'rate_limited' : 'rate_unavailable', retryAfterSeconds: d.retryAfterSeconds }
  }

  const { data: project } = await supabase.from('projects').select('idea, current_version_id').eq('id', projectId).maybeSingle()
  const p = project as { idea: string; current_version_id: string | null } | null
  if (!p) return { ok: false, code: 'project_not_found' }

  const { count } = await supabase.from('messages').select('id', { count: 'exact', head: true }).eq('project_id', projectId)
  if ((count ?? 0) >= LIMITS.ai.maxMessagesPerProject) return { ok: false, code: 'conversation_full' }
  // the opening turn may only happen once, on an empty conversation
  if (opening && (count ?? 0) > 0) return { ok: false, code: 'conversation_full' }
  const message = opening ? p.idea : text

  let files: SandboxFile[] | null = null
  if (p.current_version_id) {
    const { data: v } = await supabase.from('versions').select('files').eq('id', p.current_version_id).maybeSingle()
    const f = (v as { files: SandboxFile[] | null } | null)?.files
    files = Array.isArray(f) ? f : null
  }
  const { data: recent } = await supabase.from('messages').select('role, content').eq('project_id', projectId)
    .order('created_at', { ascending: false }).limit(LIMITS.ai.chatHistoryMessages)
  const history = ((recent ?? []) as { role: 'user' | 'assistant'; content: string }[]).reverse()

  // What happened in the latest build, so the assistant never says "no problem" about a build that failed.
  let lastBuild: string | undefined
  const { data: lb } = await supabase.from('builds').select('id, kind, status, error_code, fix_round, refunded_credits')
    .eq('project_id', projectId).order('started_at', { ascending: false }).limit(1).maybeSingle()
  const b = lb as { id: string; kind: string; status: string; error_code: string | null; fix_round: number; refunded_credits: number } | null
  if (b) {
    let detail: string | undefined
    if (b.status === 'failed') {
      const { data: ev } = await supabase.from('build_events').select('payload').eq('build_id', b.id).eq('type', 'log').order('seq', { ascending: false }).limit(5)
      detail = ((ev ?? []) as { payload: { detail?: unknown } }[]).map((e) => e.payload?.detail).find((d): d is string => typeof d === 'string')
    }
    lastBuild = describeLastBuild({ kind: b.kind, status: b.status, errorCode: b.error_code, fixRound: b.fix_round, refundedCredits: b.refunded_credits, detail })
  }

  // what is saved: the words, plus a short note about what was attached (the pictures and the document text are not stored)
  const notes = [extras.images?.length ? `[${extras.images.length} image]` : '', extras.document ? `[${extras.document.name.slice(0, 60)}]` : ''].filter(Boolean).join(' ')
  const stored = `${message}${notes ? `\n${notes}` : ''}`.slice(0, 3_900)
  let result: Awaited<ReturnType<typeof chatTurn>>
  try {
    // only the strong model can see pictures; plain turns stay on the cheap chat model
    const model = extras.images?.length ? ai.models.architect : ai.models.chat
    result = await chatTurn(ai.client, model, { idea: p.idea, files, history, message, opening, lastBuild, images: extras.images, document: extras.document })
  } catch (err) {
    const code = err instanceof AiError ? err.code : 'ai_error'
    console.error('chat FAILED', JSON.stringify({ code, detail: safeLog(err instanceof AiError ? (err.detail ?? '') : 'error', 200) }))
    return { ok: false, code: 'ai_failed', detail: code }
  }

  // a question about the platform itself is never turned into a build, whatever the model answered
  const forceChat = isPlatformQuestion(message) && result.turn.intent === 'build'
  if (forceChat) result.turn = { intent: 'chat', reply: result.turn.reply }
  const action: ChatAction | null =
    result.turn.intent === 'build'
      ? { type: 'build', kind: p.current_version_id ? 'edit' : 'create', brief: result.turn.brief, state: 'pending' }
      : result.turn.options?.length
        ? { type: 'choices', options: result.turn.options, state: 'pending' }
        : null
  const { data: inserted, error } = await admin.from('messages')
    .insert(messageRows({ projectId, userId, message: stored, reply: result.turn.reply, action, usage: result.usage }))
    .select(MESSAGE_COLUMNS)
  if (error || !inserted) return { ok: false, code: 'ai_failed', detail: 'save_failed' }
  const rows = (inserted as MessageRow[]).map(toMessageView)
  // The two rows are inserted together; keep them in conversation order (user first).
  rows.sort((a, b) => (a.role === b.role ? 0 : a.role === 'user' ? -1 : 1))
  return { ok: true, messages: rows }
}

export const sendMessage = createServerFn({ method: 'POST' })
  .validator((d: unknown) =>
    z
      .object({
        projectId: z.string().uuid(),
        text: z.string().trim().min(1).max(LIMITS.ai.chatMaxMessageChars),
        /** Pictures, already shrunk in the browser: JPEG, PNG or WebP data URLs, at most two, each under about 500 KB. */
        images: z.array(z.string().max(700_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)).max(2).optional(),
        document: z.object({ name: z.string().trim().min(1).max(120), text: z.string().max(12_000) }).optional(),
      })
      .parse(d),
  )
  .handler(({ data }): Promise<SendResult> => runTurn(data.projectId, data.text, false, { images: data.images, document: data.document }))

/** The assistant's welcome: answers the project idea with a short restatement and two questions. Only on an empty conversation. */
export const startConversation = createServerFn({ method: 'POST' })
  .validator((d: unknown) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(({ data }): Promise<SendResult> => runTurn(data.projectId, '', true))

/** "Not now" on a proposal. Only the owner of the message can do it. */
export const dismissAction = createServerFn({ method: 'POST' })
  .validator((d: unknown) => z.object({ messageId: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    const { supabase } = await requireUser()
    const admin = createAdminClient()
    if (!admin) return { ok: false }
    const { data: m } = await supabase.from('messages').select('action').eq('id', data.messageId).maybeSingle()
    const action = (m as { action: ChatAction | null } | null)?.action
    if (!action || action.type !== 'build' || action.state !== 'pending') return { ok: false }
    const { error } = await admin.from('messages').update({ action: { ...action, state: 'dismissed' } }).eq('id', data.messageId)
    return { ok: !error }
  })
