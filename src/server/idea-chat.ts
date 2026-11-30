import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { ideaTurn, type IdeaTurn } from './ai/idea-chat'
import { AiError } from './ai/openrouter'
import { createAi } from './builds/deps'
import { LIMITS } from './config/limits'
import { getEnv } from './env'
import { checkRateLimit } from './ratelimit'
import { safeLog } from './scrub'
import { requireUser } from './supabase'

export type IdeaChatResult =
  | { ok: true; turn: IdeaTurn }
  | { ok: false; code: 'not_available' | 'rate_limited' | 'rate_unavailable' | 'ai_failed'; retryAfterSeconds?: number }

/**
 * Chat on the start screen, before any project exists. Stateless: nothing is written to the database and no
 * sandbox or credit is touched. Same sign-in and rate limits as project chat.
 */
export const ideaChat = createServerFn({ method: 'POST' })
  .validator((d: unknown) =>
    z.object({
      text: z.string().trim().min(1).max(LIMITS.ai.chatMaxMessageChars),
      history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(LIMITS.ai.chatMaxMessageChars) })).max(LIMITS.ai.chatHistoryMessages * 2),
    }).parse(d),
  )
  .handler(async ({ data }): Promise<IdeaChatResult> => {
    const { supabase } = await requireUser()
    const ai = createAi(getEnv())
    if (!ai) return { ok: false, code: 'not_available' }
    for (const bucket of ['chatBurst', 'chatMessage'] as const) {
      const d = await checkRateLimit(supabase, bucket)
      if (!d.allowed) return { ok: false, code: d.reason === 'limited' ? 'rate_limited' : 'rate_unavailable', retryAfterSeconds: d.retryAfterSeconds }
    }
    try {
      const { turn } = await ideaTurn(ai.client, ai.models.planner, data.history, data.text)
      return { ok: true, turn }
    } catch (err) {
      console.error('idea chat FAILED', JSON.stringify({ code: err instanceof AiError ? err.code : 'ai_error', detail: safeLog(err instanceof AiError ? (err.detail ?? '') : 'error', 200) }))
      return { ok: false, code: 'ai_failed' }
    }
  })
