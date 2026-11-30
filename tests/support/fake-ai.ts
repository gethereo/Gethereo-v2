// TEST ONLY: a scripted stand-in for OpenRouter.
import type { ChatRequest, ChatResult, OpenRouter } from '../../src/server/ai/openrouter'

export function fakeAi(answers: (string | Error | ((req: ChatRequest) => string))[], usage = { promptTokens: 1000, completionTokens: 500, costUsd: 0.01 }) {
  const calls: ChatRequest[] = []
  const queue = [...answers]
  const ai: OpenRouter = {
    async chat(req: ChatRequest): Promise<ChatResult> {
      calls.push(req)
      const next = queue.shift()
      if (next === undefined) throw new Error('fake AI ran out of answers')
      if (next instanceof Error) throw next
      return { text: typeof next === 'function' ? next(req) : next, usage }
    },
  }
  return { ai, calls }
}

export const SPEC = JSON.stringify({ name: 'Shop', summary: 'A small shop.', screens: ['Home'], files: [{ path: 'src/App.tsx', purpose: 'main' }] })
export const filesJson = (files: Record<string, string>) =>
  JSON.stringify({ files: Object.entries(files).map(([path, content]) => ({ path, content })) })
