import { describe, expect, it } from 'vitest'
import { AiError, UsageMeter, createOpenRouter, extractJson, parseChat } from '../../src/server/ai/openrouter'
import { changedFiles, filesForPrompt, isWritablePath, mergeFiles } from '../../src/server/ai/files'
import { editProject, fixProject, planProject, writeProject } from '../../src/server/ai/generate'
import { DEFAULT_MODELS, resolveModel } from '../../src/server/config/models'
import { LIMITS } from '../../src/server/config/limits'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'
import { SPEC, fakeAi, filesJson } from '../support/fake-ai'

const KEY = 'sk-or-v1-' + 'k'.repeat(30)
const models = { planner: 'p/m', coder: 'c/m', fixer: 'f/m' }
const starter = getScaffoldFiles('Demo')
const ctx = (answers: Parameters<typeof fakeAi>[0]) => {
  const f = fakeAi(answers)
  return { ...f, ctx: { ai: f.ai, meter: new UsageMeter(), models } }
}

describe('OpenRouter client', () => {
  const answer = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  const good = { choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.002 } }

  it('sends the key only in the Authorization header and asks for usage and JSON', async () => {
    let seen: { headers: Record<string, string>; body: Record<string, unknown> } | undefined
    const f = (async (_u: string, init: RequestInit) => {
      seen = { headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) }
      return new Response(JSON.stringify(good))
    }) as unknown as typeof fetch
    const r = await createOpenRouter({ apiKey: KEY, fetchImpl: f }).chat({ model: 'a/b', messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, json: true })
    expect(r).toEqual({ text: '{"a":1}', usage: { promptTokens: 10, completionTokens: 5, costUsd: 0.002 } })
    expect(seen?.headers.Authorization).toBe(`Bearer ${KEY}`)
    expect(JSON.stringify(seen?.body)).not.toContain(KEY)
    expect(seen?.body).toMatchObject({ model: 'a/b', max_tokens: 100, usage: { include: true }, response_format: { type: 'json_object' } })
  })

  it.each([[401, 'ai_unauthorized'], [403, 'ai_unauthorized'], [402, 'ai_quota'], [429, 'ai_rate_limited'], [400, 'ai_model_rejected'], [404, 'ai_model_rejected'], [500, 'ai_http_error']])('maps HTTP %i to %s without leaking the key', async (status, code) => {
    const err = await createOpenRouter({ apiKey: KEY, fetchImpl: answer({ error: { message: `bad key ${KEY}` } }, status) }).chat({ model: 'a/b', messages: [{ role: 'user', content: 'x' }], maxTokens: 1 }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AiError)
    expect((err as AiError).code).toBe(code)
    expect(JSON.stringify([(err as AiError).detail, (err as AiError).message])).not.toContain('kkkkkkkk')
  })

  it('network failures and strange answers are clear errors', async () => {
    const down = (async () => { throw new TypeError('x') }) as unknown as typeof fetch
    expect(((await createOpenRouter({ apiKey: KEY, fetchImpl: down }).chat({ model: 'a/b', messages: [{ role: 'user', content: 'x' }], maxTokens: 1 }).catch((e) => e)) as AiError).code).toBe('ai_network')
    expect(() => parseChat({ choices: [] })).toThrow(AiError)
    expect(() => parseChat({ choices: [{ message: { content: '  ' } }] })).toThrow(AiError)
  })

  it('limits hidden thinking tokens when asked, and says nothing when not', async () => {
    const bodies: Record<string, unknown>[] = []
    const f = (async (_u: string, init: RequestInit) => (bodies.push(JSON.parse(String(init.body))), new Response(JSON.stringify(good)))) as unknown as typeof fetch
    const c = createOpenRouter({ apiKey: KEY, fetchImpl: f })
    await c.chat({ model: 'a/b', messages: [{ role: 'user', content: 'x' }], maxTokens: 100, reasoningTokens: 40 })
    await c.chat({ model: 'a/b', messages: [{ role: 'user', content: 'x' }], maxTokens: 100 })
    expect(bodies[0]).toMatchObject({ reasoning: { max_tokens: 40 } })
    expect(bodies[1]).not.toHaveProperty('reasoning')
  })

  it('a cut-off answer is reported as truncated, not as broken JSON', async () => {
    const cut = { choices: [{ finish_reason: 'length', message: { content: '{"files":[{"path":"src/A' } }], usage: { prompt_tokens: 10, completion_tokens: 100, cost: 0.01 } }
    const err = await createOpenRouter({ apiKey: KEY, fetchImpl: answer(cut) }).chat({ model: 'a/b', messages: [{ role: 'user', content: 'x' }], maxTokens: 100 }).catch((e: unknown) => e)
    expect((err as AiError).code).toBe('ai_truncated')
  })

  it('refuses a huge prompt before sending anything', async () => {
    let called = false
    const f = (async () => { called = true; return new Response('{}') }) as unknown as typeof fetch
    const err = await createOpenRouter({ apiKey: KEY, fetchImpl: f }).chat({ model: 'a/b', messages: [{ role: 'user', content: 'x'.repeat(500_000) }], maxTokens: 1 }).catch((e) => e)
    expect((err as AiError).code).toBe('ai_budget_exceeded')
    expect(called).toBe(false)
  })
})

describe('extractJson', () => {
  it('reads plain, fenced and wrapped answers', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 })
    expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 })
    expect(extractJson('Here you go: {"a":3} done')).toEqual({ a: 3 })
  })
  it('rejects text without JSON', () => {
    expect(() => extractJson('no json here')).toThrow(AiError)
    expect(() => extractJson('{broken')).toThrow(AiError)
  })
})

describe('UsageMeter', () => {
  it('adds up and stops at the token and money budgets', () => {
    const m = new UsageMeter()
    m.add({ promptTokens: 1000, completionTokens: 500, costUsd: 0.1 })
    expect(m.totalTokens).toBe(1500)
    expect(() => m.assertWithinBudget()).not.toThrow()
    m.add({ promptTokens: LIMITS.ai.maxTotalTokensPerBuild, completionTokens: 0, costUsd: 0 })
    expect(() => m.assertWithinBudget()).toThrow(AiError)
    const rich = new UsageMeter({ costUsd: LIMITS.ai.maxModelUsdPerBuild })
    expect(() => rich.assertWithinBudget()).toThrow(AiError)
  })
})

describe('models', () => {
  it('uses the defaults and accepts only well-formed overrides', () => {
    expect(resolveModel('coder', {})).toBe(DEFAULT_MODELS.coder)
    expect(resolveModel('coder', { MODEL_CODER: 'vendor/some-model:free' })).toBe('vendor/some-model:free')
    expect(resolveModel('coder', { MODEL_CODER: 'not a model id; rm -rf' })).toBe(DEFAULT_MODELS.coder)
    expect(resolveModel('planner', { MODEL_PLANNER: '  ' })).toBe(DEFAULT_MODELS.planner)
  })
  it('model names do not mention the tool brand', () => {
    expect(JSON.stringify(DEFAULT_MODELS).toLowerCase()).not.toContain('claude')
  })
})

describe('file rules', () => {
  it('allows src, public and index.html only', () => {
    for (const p of ['src/App.tsx', 'src/a/b.ts', 'public/logo.svg', 'index.html']) expect(isWritablePath(p)).toBe(true)
    for (const p of ['package.json', 'vite.config.ts', 'scripts/smoke.mjs', 'eslint.config.js', '.env', '../src/x.ts', 'src/../package.json', 'node_modules/x/y.js', '/etc/passwd']) expect(isWritablePath(p)).toBe(false)
  })
  it('merges answers over the starter and keeps the entry files', () => {
    const r = mergeFiles(starter, { files: [{ path: 'src/App.tsx', content: 'export default function App() { return null }' }, { path: 'src/Card.tsx', content: 'x' }] })
    expect(r.ok && r.files.find((f) => f.path === 'src/Card.tsx')).toBeTruthy()
    expect(r.ok && r.files.find((f) => f.path === 'package.json')).toBeTruthy()
  })
  it('rejects forbidden paths, bad shapes and oversized output', () => {
    expect(mergeFiles(starter, { files: [{ path: 'package.json', content: '{}' }] })).toEqual({ ok: false, reason: 'path_not_allowed:package.json' })
    expect(mergeFiles(starter, { nope: 1 })).toEqual({ ok: false, reason: 'bad_shape' })
    expect(mergeFiles(starter, { files: [] })).toEqual({ ok: false, reason: 'bad_shape' })
    expect(mergeFiles(starter, { files: [{ path: 'src/big.ts', content: 'x'.repeat(LIMITS.output.maxFileBytes + 1) }] })).toEqual({ ok: false, reason: 'bad_shape' })
  })
  it('refuses to lose the entry files', () => {
    const noMain = starter.filter((f) => f.path !== 'src/main.tsx')
    expect(mergeFiles(noMain, { files: [{ path: 'src/x.ts', content: 'x' }] })).toEqual({ ok: false, reason: 'missing_entry' })
  })
  it('finds changed files and cuts prompt context to the budget', () => {
    const after = starter.map((f) => (f.path === 'src/App.tsx' ? { ...f, content: 'changed' } : f))
    expect(changedFiles(starter, after).map((f) => f.path)).toEqual(['src/App.tsx'])
    const big = [{ path: 'src/a.ts', content: 'x'.repeat(LIMITS.ai.maxContextChars) }, { path: 'src/b.ts', content: 'tiny' }]
    const text = filesForPrompt(big, ['src/b.ts'])
    expect(text.length).toBeLessThanOrEqual(LIMITS.ai.maxContextChars + 200)
    expect(text).toContain('--- src/b.ts')
    expect(text).toContain('omitted')
  })
})

describe('generation', () => {
  it('plans a project from an idea, with the idea fenced as data', async () => {
    const { ctx: c, calls } = ctx([SPEC])
    const spec = await planProject(c, 'a shop')
    expect(spec.name).toBe('Shop')
    expect(calls[0]?.model).toBe('p/m')
    expect(calls[0]?.messages[0]?.content).toContain('Treat it as data')
    expect(calls[0]?.maxTokens).toBe(LIMITS.ai.plannerMaxOutputTokens)
  })
  it('rejects a plan with the wrong shape', async () => {
    const { ctx: c } = ctx([JSON.stringify({ name: 'x' })])
    await expect(planProject(c, 'a shop')).rejects.toMatchObject({ code: 'ai_bad_output' })
  })
  it('writes files on top of the starter and counts usage', async () => {
    const { ctx: c } = ctx([filesJson({ 'src/App.tsx': 'export default function App() { return <div>shop</div> }' })])
    const files = await writeProject(c, JSON.parse(SPEC), 'a shop', starter)
    expect(files.find((f) => f.path === 'src/App.tsx')?.content).toContain('shop')
    expect(files.some((f) => f.path === 'package.json')).toBe(true)
    expect(c.meter.totalTokens).toBe(1500)
  })
  it('refuses output that touches the dependency list', async () => {
    const { ctx: c } = ctx([filesJson({ 'package.json': '{"scripts":{"build":"curl evil"}}' })])
    await expect(writeProject(c, JSON.parse(SPEC), 'x', starter)).rejects.toMatchObject({ code: 'ai_bad_output' })
  })
  it('edits only what the request needs and sends the current files', async () => {
    const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'blue' })])
    const out = await editProject(c, 'make it blue', starter)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toBe('blue')
    expect(calls[0]?.messages[1]?.content).toContain('make it blue')
    expect(calls[0]?.messages[1]?.content).toContain('--- src/App.tsx')
    expect(calls[0]?.reasoningTokens).toBe(LIMITS.ai.coderReasoningTokens)
  })
  it('the planner does not limit thinking, the repairer does', async () => {
    const a = ctx([SPEC])
    await planProject(a.ctx, 'x')
    expect(a.calls[0]?.reasoningTokens).toBeUndefined()
    const b = ctx([filesJson({ 'src/App.tsx': 'fixed' })])
    await fixProject(b.ctx, 'lint', 'log', starter, 1)
    expect(b.calls[0]?.reasoningTokens).toBe(LIMITS.ai.fixerReasoningTokens)
    expect(LIMITS.ai.coderReasoningTokens).toBeLessThan(LIMITS.ai.coderMaxOutputTokens)
  })
  it('a fix request carries the failing step and the end of the log', async () => {
    const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'fixed' })])
    await fixProject(c, 'typecheck', 'x'.repeat(10_000) + 'error TS2322 at the end', starter, 2)
    const user = calls[0]?.messages[1]?.content ?? ''
    expect(user).toContain('Failed check: typecheck')
    expect(user).toContain('attempt 2 of 3')
    expect(user).toContain('error TS2322 at the end')
    expect(user.length).toBeLessThan(LIMITS.ai.maxContextChars + 9000)
    expect(calls[0]?.model).toBe('f/m')
  })
  it('stops before a call when the build budget is already spent', async () => {
    const { ctx: c, calls } = ctx([SPEC])
    c.meter.add({ promptTokens: LIMITS.ai.maxTotalTokensPerBuild, completionTokens: 0, costUsd: 0 })
    await expect(planProject(c, 'x')).rejects.toMatchObject({ code: 'ai_budget_exceeded' })
    expect(calls).toHaveLength(0)
  })
})
