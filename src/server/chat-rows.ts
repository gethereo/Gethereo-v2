import type { ChatAction } from './chat'

type Usage = { promptTokens: number; completionTokens: number; costUsd: number }

/**
 * The two rows of one chat turn (the person's message and the assistant's answer), inserted together.
 * Both rows MUST carry the same columns: a bulk insert fills a missing column with NULL, which the NOT NULL
 * token and cost columns refuse (this was found on the first real run).
 */
export function messageRows(p: { projectId: string; userId: string; message: string; reply: string; action: ChatAction | null; usage: Usage }) {
  const base = { project_id: p.projectId, user_id: p.userId }
  return [
    { ...base, role: 'user' as const, content: p.message, action: null, tokens_in: 0, tokens_out: 0, model_cost_usd: 0 },
    {
      ...base, role: 'assistant' as const, content: p.reply, action: p.action,
      tokens_in: Math.max(0, Math.round(p.usage.promptTokens)), tokens_out: Math.max(0, Math.round(p.usage.completionTokens)),
      model_cost_usd: Math.max(0, Number.isFinite(p.usage.costUsd) ? p.usage.costUsd : 0),
    },
  ]
}
