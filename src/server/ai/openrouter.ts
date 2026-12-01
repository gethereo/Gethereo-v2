import { LIMITS } from '../config/limits'
import { safeLog, scrubSecrets } from '../scrub'

/**
 * The only code that talks to OpenRouter. Server side only. The key is read here and nowhere else,
 * is sent only in the Authorization header, and never appears in errors or logs.
 */
export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

export type AiErrorCode =
  | 'ai_unavailable' | 'ai_unauthorized' | 'ai_quota' | 'ai_rate_limited' | 'ai_model_rejected'
  | 'ai_http_error' | 'ai_network' | 'ai_bad_output' | 'ai_truncated' | 'ai_budget_exceeded'

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    readonly status?: number,
    readonly detail?: string,
    /** Tokens and cost of a call that was paid for but gave no usable answer (cut off), so the build still counts them. */
    readonly usage?: Usage,
    /** The text of a cut-off answer: the files that were already complete in it can still be used. */
    readonly partial?: string,
  ) {
    super(code)
  }
}

/** A message is plain text, or text plus pictures (for a model that can see). */
export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | ContentPart[]
}
const lengthOf = (c: ChatMessage['content']) => (typeof c === 'string' ? c.length : c.reduce((n, p) => n + (p.type === 'text' ? p.text.length : 0), 0))

export interface Usage {
  promptTokens: number
  completionTokens: number
  costUsd: number
}

export interface ChatRequest {
  model: string
  messages: ChatMessage[]
  maxTokens: number
  temperature?: number
  /** Ask for a JSON object answer. */
  json?: boolean
  /** Cap on hidden thinking tokens for reasoning models (they count towards maxTokens). */
  reasoningTokens?: number
}

export interface ChatResult {
  text: string
  usage: Usage
  finishReason?: string
}

export interface OpenRouterConfig {
  apiKey: string
  fetchImpl?: typeof fetch
  url?: string
}

export function createOpenRouter(cfg: OpenRouterConfig) {
  const f = cfg.fetchImpl ?? fetch
  return {
    async chat(req: ChatRequest): Promise<ChatResult> {
      const promptChars = req.messages.reduce((n, m) => n + lengthOf(m.content), 0)
      if (promptChars > 400_000) throw new AiError('ai_budget_exceeded', undefined, 'prompt too large')
      let res: Response
      try {
        res = await f(cfg.url ?? OPENROUTER_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
            'content-type': 'application/json',
            'X-Title': 'Gethereo',
          },
          body: JSON.stringify({
            model: req.model,
            messages: req.messages,
            max_tokens: req.maxTokens,
            temperature: req.temperature ?? 0.2,
            usage: { include: true },
            ...(req.json ? { response_format: { type: 'json_object' } } : {}),
            ...(req.reasoningTokens ? { reasoning: { max_tokens: req.reasoningTokens } } : {}),
          }),
          signal: AbortSignal.timeout(LIMITS.ai.requestTimeoutMs),
        })
      } catch {
        throw new AiError('ai_network')
      }
      if (!res.ok) {
        let detail: string | undefined
        try {
          detail = safeLog((await res.text()).replace(/\s+/g, ' ').trim(), 300) || undefined
        } catch {
          /* no body */
        }
        if (res.status === 401 || res.status === 403) throw new AiError('ai_unauthorized', res.status, detail)
        if (res.status === 402) throw new AiError('ai_quota', res.status, detail)
        if (res.status === 429) throw new AiError('ai_rate_limited', res.status, detail)
        if (res.status === 400 || res.status === 404) throw new AiError('ai_model_rejected', res.status, detail)
        throw new AiError('ai_http_error', res.status, detail)
      }
      let data: unknown
      let raw = ''
      try {
        raw = await res.text()
        data = parseBody(raw)
      } catch {
        // say what came back (its first characters, scrubbed): "not JSON" alone hid the real cause three times
        throw new AiError('ai_bad_output', res.status, `answer was not JSON (starts with: ${scrubSecrets(raw.slice(0, 80).replace(/\s+/g, ' '))})`)
      }
      const result = parseChat(data)
      // A cut-off answer is almost always broken JSON. Say so plainly instead of failing later.
      if (result.finishReason === 'length') throw new AiError('ai_truncated', undefined, 'the answer hit the output limit and was cut off', result.usage, result.text)
      return result
    },
  }
}

/**
 * OpenRouter keeps a slow request alive by sending blank lines and comment lines (": OPENROUTER PROCESSING") before
 * the JSON. A plain res.json() fails on those, which is what "answer was not JSON" was on long calls. Skips them.
 */
export function parseBody(raw: string): unknown {
  const body = raw.split(/\r?\n/).filter((line) => !line.startsWith(':')).join('\n').trim()
  return JSON.parse(body)
}

export type OpenRouter = ReturnType<typeof createOpenRouter>

export function parseChat(data: unknown): ChatResult {
  const d = data as {
    choices?: { finish_reason?: unknown; message?: { content?: unknown } }[]
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; cost?: unknown }
  }
  const text = d?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || text.trim() === '') throw new AiError('ai_bad_output', undefined, 'empty answer')
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
  const finish = d.choices?.[0]?.finish_reason
  return {
    text,
    finishReason: typeof finish === 'string' ? finish : undefined,
    usage: { promptTokens: num(d.usage?.prompt_tokens), completionTokens: num(d.usage?.completion_tokens), costUsd: num(d.usage?.cost) },
  }
}

/** Pulls a JSON object out of a model answer (handles ``` fences and text around it). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced?.[1] ?? text).trim()
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start < 0 || end <= start) throw new AiError('ai_bad_output', undefined, 'no JSON object in answer')
  try {
    return JSON.parse(candidate.slice(start, end + 1))
  } catch {
    throw new AiError('ai_bad_output', undefined, 'JSON could not be parsed')
  }
}

/** Running total for one build; refuses calls that would pass the budget. */
export class UsageMeter {
  promptTokens = 0
  completionTokens = 0
  costUsd = 0
  constructor(initial?: Partial<Usage>) {
    this.promptTokens = initial?.promptTokens ?? 0
    this.completionTokens = initial?.completionTokens ?? 0
    this.costUsd = initial?.costUsd ?? 0
  }
  add(u: Usage) {
    this.promptTokens += u.promptTokens
    this.completionTokens += u.completionTokens
    this.costUsd += u.costUsd
  }
  get totalTokens() {
    return this.promptTokens + this.completionTokens
  }
  assertWithinBudget() {
    if (this.totalTokens >= LIMITS.ai.maxTotalTokensPerBuild || this.costUsd >= LIMITS.ai.maxModelUsdPerBuild) {
      throw new AiError('ai_budget_exceeded', undefined, `tokens=${this.totalTokens} usd=${this.costUsd.toFixed(4)}`)
    }
  }
}

/** Cheap models often answer `"brief": null` for "nothing". Treat null fields as missing before the strict check. */
export function stripNulls(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => v !== null))
}
