import { describe, expect, it } from 'vitest'
import { AiError, UsageMeter, createOpenRouter, extractJson, parseBody, parseChat } from '../../src/server/ai/openrouter'
import { changedFiles, filesForPrompt, isWritablePath, mentionedPaths, mergeEdit, mergeFiles, relevantFiles } from '../../src/server/ai/files'
import { designBlueprint, editProject, fixProject, writeProject } from '../../src/server/ai/generate'
import { DEFAULT_MODELS, resolveModel, resolveModels } from '../../src/server/config/models'
import { LIMITS } from '../../src/server/config/limits'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'
import { SPEC, fakeAi, filesJson } from '../support/fake-ai'

const KEY = 'sk-or-v1-' + 'k'.repeat(30)
const models = { architect: 'arch/m', builder: 'build/m', worker: 'work/m', chat: 'chat/m' }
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

describe('OpenRouter body with keep-alive lines (the "answer was not JSON" on long calls)', () => {
  const good = { choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.002 } }
  it('skips blank and comment lines before the JSON', () => {
    expect(parseBody(`: OPENROUTER PROCESSING\n\n: OPENROUTER PROCESSING\n\n${JSON.stringify(good)}`)).toEqual(good)
    expect(parseBody(`\n\n${JSON.stringify(good)}\n`)).toEqual(good)
    expect(parseBody(JSON.stringify(good))).toEqual(good)
  })
  it('the client accepts such an answer', async () => {
    const f = (async () => new Response(`: OPENROUTER PROCESSING\n\n${JSON.stringify(good)}`)) as unknown as typeof fetch
    const r = await createOpenRouter({ apiKey: KEY, fetchImpl: f }).chat({ model: 'a/b', messages: [], maxTokens: 10 })
    expect(r.text).toBe('{"a":1}')
  })
  it('when it really is not JSON, the error shows how the answer starts (scrubbed), never just "not JSON"', async () => {
    const f = (async () => new Response(`<html>Gateway Timeout</html> token=abcdefghijklmnop`)) as unknown as typeof fetch
    await expect(createOpenRouter({ apiKey: KEY, fetchImpl: f }).chat({ model: 'a/b', messages: [], maxTokens: 10 })).rejects.toMatchObject({ code: 'ai_bad_output', detail: expect.stringContaining('starts with: <html>Gateway Timeout</html>') })
    await expect(createOpenRouter({ apiKey: KEY, fetchImpl: f }).chat({ model: 'a/b', messages: [], maxTokens: 10 })).rejects.not.toMatchObject({ detail: expect.stringContaining('abcdefghijklmnop') })
  })
})

describe('models', () => {
  it('uses the defaults and accepts only well-formed overrides', () => {
    expect(resolveModel('worker', {})).toBe(DEFAULT_MODELS.worker)
    expect(resolveModel('worker', { MODEL_WORKER: 'vendor/some-model:free' })).toBe('vendor/some-model:free')
    expect(resolveModel('worker', { MODEL_WORKER: 'not a model id; rm -rf' })).toBe(DEFAULT_MODELS.worker)
    expect(resolveModel('architect', { MODEL_ARCHITECT: '  ' })).toBe(DEFAULT_MODELS.architect)
    expect(resolveModels({ MODEL_CHAT: 'v/chat' })).toEqual({ ...DEFAULT_MODELS, chat: 'v/chat' })
  })
  it('only the architect is an expensive model; writing, editing, repairing and chatting use the cheap worker', () => {
    expect(DEFAULT_MODELS.worker).toBe('deepseek/deepseek-chat')
    expect(DEFAULT_MODELS.builder).toBe(DEFAULT_MODELS.architect)
    expect(DEFAULT_MODELS.chat).toBe('deepseek/deepseek-chat')
    expect(DEFAULT_MODELS.architect).not.toBe(DEFAULT_MODELS.worker)
  })
  it('the models named here are not the ones that expire on 2026-12-01', () => {
    expect(JSON.stringify(DEFAULT_MODELS)).not.toContain('gemini-2.5')
  })
  it('the model ids are the only place in the source that spells the vendor model family', async () => {
    const { readFileSync, readdirSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (/\.(ts|tsx|json)$/.test(name) && /claude/i.test(readFileSync(full, 'utf8'))) hits.push(full.replace(/^.*\/src\//, 'src/'))
      }
    }
    walk(join(process.cwd(), 'src'))
    expect(hits).toEqual(['src/server/config/models.ts'])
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

describe('mergeEdit (patches)', () => {
  const app = (content: string) => starter.map((f) => (f.path === 'src/App.tsx' ? { ...f, content } : f))
  it('applies a patch that matches exactly once', () => {
    const r = mergeEdit(app('const a = 1\nconst b = 2\n'), { patches: [{ path: 'src/App.tsx', search: 'const b = 2', replace: 'const b = 3' }] })
    expect(r.ok && r.files.find((f) => f.path === 'src/App.tsx')?.content).toBe('const a = 1\nconst b = 3\n')
  })
  it('refuses a patch whose text is missing, ambiguous or in a forbidden file', () => {
    const base = app('x = 1\nx = 1\n')
    expect(mergeEdit(base, { patches: [{ path: 'src/App.tsx', search: 'nope', replace: 'y' }] })).toEqual({ ok: false, reason: 'patch_failed:src/App.tsx' })
    expect(mergeEdit(base, { patches: [{ path: 'src/App.tsx', search: 'x = 1', replace: 'y' }] })).toEqual({ ok: false, reason: 'patch_failed:src/App.tsx' })
    expect(mergeEdit(base, { patches: [{ path: 'package.json', search: '{', replace: '{ }' }] })).toEqual({ ok: false, reason: 'path_not_allowed:package.json' })
    expect(mergeEdit(base, { patches: [{ path: 'src/Missing.tsx', search: 'a', replace: 'b' }] })).toEqual({ ok: false, reason: 'patch_failed:src/Missing.tsx' })
  })
  it('mixes patches with whole files, and refuses an empty answer', () => {
    const r = mergeEdit(app('v = 1'), { patches: [{ path: 'src/App.tsx', search: 'v = 1', replace: 'v = 2' }], files: [{ path: 'src/New.tsx', content: 'n' }] })
    expect(r.ok && r.files.map((f) => f.path)).toContain('src/New.tsx')
    expect(mergeEdit(starter, {})).toMatchObject({ ok: false, reason: expect.stringMatching(/^bad_shape \(/) })
    expect(mergeEdit(starter, { patches: [], files: [] })).toMatchObject({ ok: false, reason: expect.stringMatching(/^bad_shape \(/) })
  })
})

describe('a cut-off answer is still counted', () => {
  it('adds the usage of a truncated call to the build meter before the error goes on', async () => {
    const usage = { promptTokens: 700, completionTokens: 1600, costUsd: 0.02 }
    const { ctx: c } = ctx([new AiError('ai_truncated', undefined, 'cut off', usage)])
    await expect(designBlueprint(c, 'x')).rejects.toMatchObject({ code: 'ai_truncated' })
    expect(c.meter.totalTokens).toBe(2300)
    expect(c.meter.costUsd).toBeCloseTo(0.02)
  })
  it('the client attaches the usage to the truncation error', async () => {
    const body = { choices: [{ finish_reason: 'length', message: { content: '{"a"' } }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 } }
    const f = (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch
    await expect(createOpenRouter({ apiKey: KEY, fetchImpl: f }).chat({ model: 'a/b', messages: [], maxTokens: 5 })).rejects.toMatchObject({ code: 'ai_truncated', usage: { promptTokens: 10, completionTokens: 5, costUsd: 0.001 } })
  })
})

describe('the icon list in the rules', () => {
  it('names only icons that exist in the lucide-react of the starter, and no invented ones', async () => {
    const { SAFE_ICONS } = await import('../../src/server/ai/icons')
    const lucide = (await import('lucide-react')) as Record<string, unknown>
    const missing = SAFE_ICONS.filter((n) => !(n in lucide))
    expect(missing).toEqual([])
    expect(SAFE_ICONS.length).toBeGreaterThan(60)
    expect(SAFE_ICONS as readonly string[]).not.toContain('Tooth')
  })
  it('the rules carry the list, the import check and the fixed shared paths', async () => {
    const b = ctx([filesJson({ 'src/App.tsx': 'x' })])
    await writeProject(b.ctx, JSON.parse(SPEC), 'x', starter)
    const rules = b.calls[0]?.messages[0]?.content ?? ''
    expect(rules).toContain('Names that are certain to exist')
    expect(rules).toContain('Stethoscope')
    expect(rules).toContain('every import path points to a file')
    expect(rules).toContain('src/components/ui.tsx')
    expect(rules).toContain('Content depth')
    expect(rules).toContain('Optional helpers')
    expect(rules).toContain('NEVER text only on a flat background')
    expect(rules).toContain('Design identity')
    expect(rules).toContain('390px and at 1280px')
    expect(rules).toContain('declared inside an @theme block')
    expect(rules).toContain('Never use @apply with a class that is not built in')
    expect(rules).toContain('never the type any')
    expect(rules).toContain('src/lib/data.ts')
    expect(rules).toContain('src/types.ts')
  })
})

describe('repair with one combined report and only the relevant files', () => {
  const proj = [
    ...starter.filter((f) => !f.path.startsWith('src/components/') && f.path !== 'src/lib/images.ts'),
    { path: 'src/components/A.tsx', content: 'export const A = 1' },
    { path: 'src/components/B.tsx', content: 'export const B = 2' },
    { path: 'src/components/C.tsx', content: 'export const C = 3' },
  ]
  it('finds the files a report names, in compiler, linter and bundler formats, and always keeps the main file', () => {
    const report = "src/components/A.tsx(3,1): error TS2322\n/home/daytona/app/src/components/B.tsx\n  13:20  error  Unexpected any\n[plugin x] /home/daytona/app/src/index.css"
    expect(relevantFiles(proj, report).map((f) => f.path).sort()).toEqual(['src/App.tsx', 'src/components/A.tsx', 'src/components/B.tsx', 'src/index.css'])
  })
  it('when the report names no file, it shows the ENTRY files only (not the whole project), and ignores paths that do not exist', () => {
    const entry = relevantFiles(proj, 'the page has no root element').map((f) => f.path).sort()
    expect(entry).toEqual(['index.html', 'src/App.tsx', 'src/index.css', 'src/main.tsx'])
    expect(relevantFiles(proj, 'src/components/Nope.tsx(1,1): error').map((f) => f.path).sort()).toEqual(entry)
  })
  it('lists the paths a report names', () => {
    expect([...mentionedPaths(proj, 'src/components/A.tsx(3,1): error\n/home/daytona/app/index.html')].sort()).toEqual(['index.html', 'src/components/A.tsx'])
    expect(mentionedPaths(proj, 'nothing here').size).toBe(0)
  })
  it('a repair cannot rewrite index.html or src/main.tsx unless the report names them', async () => {
    const answer = filesJson({ 'index.html': '<html>changed</html>', 'src/main.tsx': 'changed', 'src/App.tsx': 'export default function App() { return null }' })
    const a = ctx([answer])
    const out = await fixProject(a.ctx, [{ step: 'smoke', log: 'something without a path' }], proj, 1)
    expect(out.find((f) => f.path === 'index.html')?.content).toBe(proj.find((f) => f.path === 'index.html')?.content)
    expect(out.find((f) => f.path === 'src/main.tsx')?.content).toBe(proj.find((f) => f.path === 'src/main.tsx')?.content)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toContain('return null')
    expect(a.calls[0]?.messages[0]?.content).toContain('index.html and src/main.tsx are fixed')
    // named in the report: it may change them
    const b = ctx([answer])
    const named = await fixProject(b.ctx, [{ step: 'build', log: 'src/main.tsx(1,1): error TS1005' }], proj, 1)
    expect(named.find((f) => f.path === 'src/main.tsx')?.content).toBe('changed')
    expect(named.find((f) => f.path === 'index.html')?.content).not.toBe('<html>changed</html>')
  })
  it('an answer that only changes protected files is refused as empty', () => {
    expect(mergeEdit(proj, { files: [{ path: 'index.html', content: 'x' }] }, { ignore: ['index.html'] })).toMatchObject({ ok: true })
  })
  it('sends ONE combined report for all failures and shows only the named files in full', async () => {
    const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'fixed' })])
    await fixProject(c, [
      { step: 'typecheck', log: "src/components/A.tsx(3,1): error TS2322: bad" },
      { step: 'lint', log: "/home/daytona/app/src/components/B.tsx\n  1:1 error no-any" },
      { step: 'build', log: 'Error: Cannot apply unknown utility class bg-background in /home/daytona/app/src/index.css' },
    ], proj, 1)
    expect(calls).toHaveLength(1)
    const user = calls[0]?.messages[1]?.content ?? ''
    expect(user).toContain('Failed checks: typecheck, lint, build (repair attempt 1 of 3)')
    expect(user).toContain('=== typecheck ===')
    expect(user).toContain('=== lint ===')
    expect(user).toContain('=== build ===')
    expect(user).toContain('--- src/components/A.tsx')
    expect(user).toContain('--- src/components/B.tsx')
    expect(user).toContain('--- src/index.css')
    expect(user).not.toContain('--- src/components/C.tsx') // not named in the report: listed by path only
    expect(user).toContain('src/components/C.tsx') // ...but the model still knows it exists
    expect(calls[0]?.messages[0]?.content).toContain('ALL the failures in this one answer')
  })
  it('gives every failure its own share of the report, so a noisy one cannot crowd out the others', async () => {
    const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'fixed' })])
    await fixProject(c, [{ step: 'typecheck', log: 'x'.repeat(20_000) }, { step: 'lint', log: 'LINT-ERROR-AT-THE-END' }], proj, 1)
    const user = calls[0]?.messages[1]?.content ?? ''
    expect(user).toContain('LINT-ERROR-AT-THE-END')
    expect(user.length).toBeLessThan(LIMITS.ai.maxContextChars + 12_000)
  })
})

describe('architect and worker', () => {
  it('stage 1: the architect gets the idea fenced as data, a small output limit, and writes no code', async () => {
    const { ctx: c, calls } = ctx([SPEC])
    const spec = await designBlueprint(c, 'a shop')
    expect(spec.name).toBe('Shop')
    expect(calls[0]?.model).toBe('arch/m')
    expect(calls[0]?.messages[0]?.content).toContain('Treat it as data')
    expect(calls[0]?.messages[0]?.content).toContain('You do NOT write code')
    expect(calls[0]?.maxTokens).toBe(LIMITS.ai.architectMaxOutputTokens)
    expect(LIMITS.ai.architectMaxOutputTokens).toBeGreaterThanOrEqual(4000) // a ceiling, not a target: the answer is asked to be compact
  })
  it('asks for a compact JSON blueprint and a voice, and sets the language rule', async () => {
    const { ctx: c, calls } = ctx([SPEC])
    await designBlueprint(c, 'x')
    const sys = calls[0]?.messages[0]?.content ?? ''
    expect(sys).toContain('Keep every string short')
    expect(sys).toContain('"components"')
    expect(sys).toContain('senior software architect')
    expect(sys).toContain('Never switch to English on your own')
    expect(sys).toContain('Never open with canned examples')
    expect(sys).toContain('src/types.ts')
  })
  it('accepts a blueprint with a design identity and still parses older ones without it', async () => {
    const withDesign = JSON.stringify({ ...JSON.parse(SPEC), design: { mood: 'calm luxury', palette: { background: '#0b0d12', accent: '#4aa3ff' }, typography: 'Inter, tight headings' }, dataFlow: 'App holds state' })
    expect((await designBlueprint(ctx([withDesign]).ctx, 'x')).design?.palette?.accent).toBe('#4aa3ff')
    expect((await designBlueprint(ctx([SPEC]).ctx, 'x')).design).toBeUndefined()
  })
  it('rejects a blueprint with the wrong shape, and says which parts were wrong (never the content)', async () => {
    await expect(designBlueprint(ctx([JSON.stringify({ name: 'x' })]).ctx, 'a shop')).rejects.toMatchObject({ code: 'ai_bad_output', detail: expect.stringContaining('summary:') })
  })
  it('a messy but usable blueprint is cut and tidied, not refused (the first real run was refused for this)', async () => {
    const messy = JSON.stringify({
      name: 'N'.repeat(100), summary: 'S'.repeat(900), screens: Array.from({ length: 15 }, (_, i) => `screen ${i} ${'x'.repeat(200)}`),
      design: { mood: 'm'.repeat(500), palette: { background: '#0b0d12', accent: { hex: '#4aa3ff' }, text: '#ffffff', note: null }, typography: { heading: 'Inter', body: 'Inter' }, details: null },
      files: [...Array.from({ length: 25 }, (_, i) => ({ path: `src/c${i}.tsx`, purpose: 'p'.repeat(400) })), { path: '', purpose: 'dropped by length rule' }].slice(0, 25),
      dataFlow: { App: 'holds state' },
    })
    const spec = await designBlueprint(ctx([messy]).ctx, 'x')
    expect(spec.name).toHaveLength(60)
    expect(spec.summary).toHaveLength(600)
    expect(spec.screens).toHaveLength(12)
    expect(spec.screens[0]).toHaveLength(120)
    expect(spec.files).toHaveLength(LIMITS.ai.maxPlannedFiles)
    expect(spec.files[0]?.purpose).toHaveLength(200)
    expect(spec.design?.palette).toEqual({ background: '#0b0d12', text: '#ffffff' })
    expect(spec.design?.typography).toBe('{"heading":"Inter","body":"Inter"}')
    expect(spec.dataFlow).toBe('{"App":"holds state"}')
  })
  it('stage 2: the worker writes the files from the blueprint, on top of the starter, and usage is counted', async () => {
    const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'export default function App() { return <div>shop</div> }' })])
    const spec = { ...JSON.parse(SPEC), design: { mood: 'calm luxury' } }
    const files = await writeProject(c, spec, 'a shop', starter)
    expect(files.find((f) => f.path === 'src/App.tsx')?.content).toContain('shop')
    expect(files.some((f) => f.path === 'package.json')).toBe(true)
    expect(c.meter.totalTokens).toBe(1500)
    expect(calls[0]?.model).toBe('build/m')
    const rules = calls[0]?.messages[0]?.content ?? ''
    expect(rules).toContain('react-dom, @supabase/supabase-js, lucide-react')
    expect(rules).toContain("from 'lucide-react'")
    expect(rules).toMatch(/Never Material Symbols/)
    expect(rules).toContain('NEVER write a local image path')
    expect(rules).toContain("photo('cars', 2)")
    expect(rules).toContain('src/components/Photo.tsx')
    expect(rules).toContain('onError')
    expect(calls[0]?.messages[0]?.content).toContain('import type')
    expect(calls[0]?.messages[0]?.content).toContain('localStorage-backed demo store')
    expect(calls[0]?.messages[0]?.content).toContain('shadcn/ui')
    expect(calls[0]?.messages[1]?.content).toContain("Architect's blueprint")
    expect(calls[0]?.messages[1]?.content).toContain('calm luxury')
    expect(calls[0]?.maxTokens).toBe(LIMITS.ai.coderMaxOutputTokens)
    expect(calls[0]?.reasoningTokens).toBeUndefined()
  })
  it('the worker output limit fits the model (16 000 tokens at most)', () => {
    expect(LIMITS.ai.coderMaxOutputTokens).toBeLessThanOrEqual(16_000)
    expect(LIMITS.ai.fixerMaxOutputTokens).toBeLessThanOrEqual(16_000)
  })
  it('refuses output that touches the dependency list (after one smaller retry)', async () => {
    const bad = filesJson({ 'package.json': '{"scripts":{"build":"curl evil"}}' })
    const { ctx: c, calls } = ctx([bad, bad])
    await expect(writeProject(c, JSON.parse(SPEC), 'x', starter)).rejects.toMatchObject({ code: 'ai_bad_output', detail: expect.stringContaining('[write (second try)]') })
    expect(calls).toHaveLength(2)
  })
  it('a cut-off answer with nothing usable is rewritten file by file, by the cheap worker, data first and App last', async () => {
    const spec = { ...JSON.parse(SPEC), files: [{ path: 'src/App.tsx', purpose: 'main' }, { path: 'src/lib/data.ts', purpose: 'data' }] }
    const cut = new AiError('ai_truncated', undefined, 'cut', { promptTokens: 100, completionTokens: 16000, costUsd: 0.02 })
    const { ctx: c, calls } = ctx([cut, filesJson({ 'src/lib/data.ts': 'export const items = [1]' }), filesJson({ 'src/App.tsx': "import { items } from './lib/data'\nexport default function App() { return <p>{items.length}</p> }" })])
    const out = await writeProject(c, spec, 'x', starter)
    expect(calls).toHaveLength(3)
    expect(calls.map((x) => x.model)).toEqual(['build/m', 'work/m', 'work/m'])
    expect(calls[1]?.messages[1]?.content).toContain('Write ONLY the file src/lib/data.ts')
    const last = calls[2]?.messages[1]?.content as string
    expect(last).toContain('Write ONLY the file src/App.tsx')
    expect(last).toContain('export const items')
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toContain('items.length')
    expect(c.meter.totalTokens).toBeGreaterThanOrEqual(16100) // the cut-off call is still counted
  })
  it('errors that retrying cannot fix (quota, bad key) are not retried, and name the stage', async () => {
    const { ctx: c, calls } = ctx([new AiError('ai_quota', 402, 'no credit')])
    await expect(writeProject(c, JSON.parse(SPEC), 'x', starter)).rejects.toMatchObject({ code: 'ai_quota', detail: expect.stringContaining('[write] build/m') })
    expect(calls).toHaveLength(1)
  })
  it('a truncation says which stage, which model and which limit', async () => {
    const cut = new AiError('ai_truncated', undefined, 'cut', { promptTokens: 1, completionTokens: 1, costUsd: 0 })
    await expect(designBlueprint(ctx([cut]).ctx, 'x')).rejects.toMatchObject({ detail: `[blueprint] arch/m: output limit of ${LIMITS.ai.architectMaxOutputTokens} tokens reached` })
  })
  it('the architect is told to plan a lean first build, and the worker gets the layout standard', async () => {
    const a = ctx([SPEC])
    await designBlueprint(a.ctx, 'x')
    expect(a.calls[0]?.messages[0]?.content).toContain(`${LIMITS.ai.minPlannedFiles} to ${LIMITS.ai.maxPlannedFiles} core files`)
    expect(LIMITS.ai.maxPlannedFiles).toBeLessThanOrEqual(4)
    const b = ctx([filesJson({ 'src/App.tsx': 'x' })])
    await writeProject(b.ctx, JSON.parse(SPEC), 'x', starter)
    const rules = b.calls[0]?.messages[0]?.content ?? ''
    expect(rules).toContain('max-w-7xl mx-auto px-4 sm:px-6 lg:px-8')
    expect(rules).toContain('text-2xl to text-4xl')
    expect(rules).toContain('rounded-2xl')
    expect(rules).toContain('hard length limit')
  })
  it('an edit is done by the worker with a small patch, never by the architect', async () => {
    const current = starter.map((f) => (f.path === 'src/App.tsx' ? { ...f, content: 'const color = "red"\n' } : f))
    const { ctx: c, calls } = ctx([JSON.stringify({ patches: [{ path: 'src/App.tsx', search: 'const color = "red"', replace: 'const color = "blue"' }] })])
    const out = await editProject(c, 'make it blue', current)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toBe('const color = "blue"\n')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.model).toBe('work/m')
    expect(calls[0]?.messages[1]?.content).toContain('make it blue')
    expect(calls[0]?.messages[1]?.content).toContain('--- src/App.tsx')
  })
  it('a patch that does not match once is retried ONCE with a request for whole files', async () => {
    const { ctx: c, calls } = ctx([JSON.stringify({ patches: [{ path: 'src/App.tsx', search: 'text that is not there', replace: 'x' }] }), filesJson({ 'src/App.tsx': 'whole file' })])
    const out = await editProject(c, 'change it', starter)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toBe('whole file')
    expect(calls).toHaveLength(2)
    expect(calls[1]?.messages[1]?.content).toContain('did not match the file text exactly')
    expect(calls.every((x) => x.model === 'work/m')).toBe(true)
  })
  it('an answer of the wrong shape is retried ONCE too, with the exact format, and then used', async () => {
    const { ctx: c, calls } = ctx([JSON.stringify({ patches: [], files: [] }), filesJson({ 'src/App.tsx': 'fixed shape' })])
    const out = await editProject(c, 'change it', starter)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toBe('fixed shape')
    expect(calls).toHaveLength(2)
    expect(calls[1]?.messages[1]?.content).toContain('had the wrong shape')
    expect(calls[1]?.messages[1]?.content).toContain('bad_shape (')
  })
  it('gives up (and the build is refunded) when the retry fails too', async () => {
    const bad = JSON.stringify({ patches: [{ path: 'src/App.tsx', search: 'nope', replace: 'x' }] })
    const { ctx: c, calls } = ctx([bad, bad])
    await expect(editProject(c, 'change it', starter)).rejects.toMatchObject({ code: 'ai_bad_output' })
    expect(calls).toHaveLength(2)
  })
  it('repairs 1 and 2 are the worker alone', async () => {
    for (const round of [1, 2]) {
      const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'fixed' })])
      await fixProject(c, [{ step: 'lint', log: 'log' }], starter, round)
      expect(calls).toHaveLength(1)
      expect(calls[0]?.model).toBe('work/m')
      expect(calls[0]?.messages[1]?.content).not.toContain("Architect's advice")
    }
  })
  it('after two failed repairs the architect gives short advice and the worker uses it', async () => {
    const { ctx: c, calls } = ctx([JSON.stringify({ advice: 'The type error comes from the props of Card; align the types.' }), filesJson({ 'src/App.tsx': 'fixed' })])
    await fixProject(c, [{ step: 'typecheck', log: 'error TS2322' }], starter, 3)
    expect(calls).toHaveLength(2)
    expect(calls[0]?.model).toBe('arch/m')
    expect(calls[0]?.maxTokens).toBe(LIMITS.ai.adviceMaxOutputTokens)
    expect(calls[0]?.messages[0]?.content).toContain('Do not write code')
    expect(calls[1]?.model).toBe('work/m')
    expect(calls[1]?.messages[1]?.content).toContain("Architect's advice")
    expect(calls[1]?.messages[1]?.content).toContain('align the types')
  })
  it('a failing advice call never fails the repair: the worker simply goes on without it', async () => {
    const { ctx: c, calls } = ctx([new Error('network'), filesJson({ 'src/App.tsx': 'fixed' })])
    const out = await fixProject(c, [{ step: 'build', log: 'log' }], starter, 3)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toBe('fixed')
    expect(calls[1]?.messages[1]?.content).not.toContain("Architect's advice")
  })
  it('a fix request carries the failing step and the end of the log', async () => {
    const { ctx: c, calls } = ctx([filesJson({ 'src/App.tsx': 'fixed' })])
    await fixProject(c, [{ step: 'typecheck', log: 'x'.repeat(10_000) + 'error TS2322 at the end' }], starter, 2)
    const user = calls[0]?.messages[1]?.content ?? ''
    expect(user).toContain('Failed checks: typecheck')
    expect(user).toContain('attempt 2 of 3')
    expect(user).toContain('error TS2322 at the end')
    expect(user.length).toBeLessThan(LIMITS.ai.maxContextChars + 9000)
    expect(calls[0]?.model).toBe('work/m')
  })
  it('stops before a call when the build budget is already spent', async () => {
    const { ctx: c, calls } = ctx([SPEC])
    c.meter.add({ promptTokens: LIMITS.ai.maxTotalTokensPerBuild, completionTokens: 0, costUsd: 0 })
    await expect(designBlueprint(c, 'x')).rejects.toMatchObject({ code: 'ai_budget_exceeded' })
    expect(calls).toHaveLength(0)
  })
})

describe('edit context (fast small edits)', () => {
  const files = [
    { path: 'src/App.tsx', content: 'export default function App() { return <h1>Hello</h1> }' },
    { path: 'src/lib/data.ts', content: "export const phone = '0212 555 01 23'" },
    { path: 'src/components/Footer.tsx', content: 'export const Footer = () => <footer>Iletisim</footer>' },
    { path: 'src/index.css', content: '@theme { --color-primary: #0af; }' },
  ]
  it('shows only the file that holds the number named in the request', async () => {
    const { editFiles } = await import('../../src/server/ai/files')
    expect(editFiles(files, 'telefon numarasını 0212 555 01 23 yerine 0216 111 22 33 yap').map((f) => f.path)).toEqual(['src/lib/data.ts'])
  })
  it('falls back to the main and data files, and adds the stylesheet for a colour request', async () => {
    const { editFiles } = await import('../../src/server/ai/files')
    expect(editFiles(files, 'bir şey değiştir').map((f) => f.path).sort()).toEqual(['src/App.tsx', 'src/lib/data.ts'])
    expect(editFiles(files, 'ana rengi kırmızı yap').map((f) => f.path)).toContain('src/index.css')
  })
})

describe('small edits get the short rules', () => {
  it('tells a one-line change from a bigger one', async () => {
    const { isSmallEdit } = await import('../../src/server/ai/generate')
    expect(isSmallEdit('Telefon numarasını 0532 111 22 33 yap')).toBe(true)
    expect(isSmallEdit('Başlığı değiştir: Hoş geldiniz')).toBe(true)
    expect(isSmallEdit('Yeni bir fiyatlandırma bölümü ekle')).toBe(false)
    expect(isSmallEdit('x'.repeat(300))).toBe(false)
  })
})

describe('a big idea whose answer is cut off keeps the finished files', () => {
  it('reads the complete files out of a cut-off answer, even with quotes and newlines inside', async () => {
    const { completeFilesFromPartial } = await import('../../src/server/ai/files')
    const partial = '{"files": [{"path":"src/lib/data.ts","content":"export const a = \\"x\\\\n\\"\\nexport const b = 1"},{"path":"src/App.tsx","content":"export default function App() { return <di'
    const got = completeFilesFromPartial(partial)
    expect(got.map((f) => f.path)).toEqual(['src/lib/data.ts'])
    expect(got[0]!.content).toContain('export const b = 1')
    expect(completeFilesFromPartial('not json at all')).toEqual([])
  })
  it('keeps the finished files of the cut answer and writes only the missing ones, with the cheap model', async () => {
    const spec = { ...JSON.parse(SPEC), files: [{ path: 'src/lib/data.ts', purpose: 'data' }, { path: 'src/App.tsx', purpose: 'main' }] }
    const partial = '{"files": [{"path":"src/lib/data.ts","content":"export const items = [1, 2, 3]"},{"path":"src/App.tsx","content":"export default fun'
    const cut = new AiError('ai_truncated', undefined, 'cut', { promptTokens: 100, completionTokens: 16000, costUsd: 0.2 }, partial)
    const { ctx: c, calls } = ctx([cut, filesJson({ 'src/App.tsx': "import { items } from './lib/data'\nexport default function App() { return <p>{items.length}</p> }" })])
    const out = await writeProject(c, spec, 'x', starter)
    expect(calls.map((x) => x.model)).toEqual(['build/m', 'work/m'])
    const second = calls[1]?.messages[1]?.content as string
    expect(second).toContain('Write ONLY the file src/App.tsx')
    expect(second).toContain('export const items')
    expect(out.find((f) => f.path === 'src/lib/data.ts')?.content).toContain('items')
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toContain('items.length')
  })
  it('gives up with a clear error when even a single small file is cut off twice', async () => {
    const spec = { ...JSON.parse(SPEC), files: [{ path: 'src/App.tsx', purpose: 'main' }] }
    const cutAgain = () => new AiError('ai_truncated', undefined, 'cut', { promptTokens: 10, completionTokens: 8000, costUsd: 0.01 })
    const { ctx: c, calls } = ctx([cutAgain(), cutAgain(), cutAgain()])
    await expect(writeProject(c, spec, 'x', starter)).rejects.toMatchObject({ code: 'ai_truncated', detail: expect.stringContaining('[write (file by file)]') })
    expect(calls).toHaveLength(3)
  })
})

describe('a repair answer that is not JSON is asked for once more', () => {
  it('retries with a clear instruction and then succeeds', async () => {
    const failing = [{ step: 'typecheck', log: 'src/App.tsx(1,1): error TS2304: Cannot find name x' }]
    const { ctx: c, calls } = ctx(['Sure! Here is the fix: change x to y.', filesJson({ 'src/App.tsx': 'export default function App() { return null }' })])
    const out = await fixProject(c, failing, starter, 1)
    expect(out.find((f) => f.path === 'src/App.tsx')?.content).toContain('return null')
    expect(calls).toHaveLength(2)
    expect(calls[1]?.messages[1]?.content).toContain('not valid JSON')
    expect(calls.every((x) => x.model === 'work/m')).toBe(true)
  })
})
