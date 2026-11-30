import { describe, expect, it } from 'vitest'
import { AiError } from '../../src/server/ai/openrouter'
import { advanceBuild } from '../../src/server/builds/advance'
import { LIMITS } from '../../src/server/config/limits'
import { CHECKS } from '../../src/server/sandbox/checks'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'
import { SPEC, fakeAi, filesJson } from '../support/fake-ai'
import { FakeSandbox, fakeProvider } from '../support/fakes'
import { MemoryJobStore } from '../support/memory-job-store'

const starter = getScaffoldFiles('Shop')
const APP_V1 = 'export default function App() { return <div>shop</div> }'
const APP_V2 = 'export default function App() { return <main>fixed shop</main> }'
const models = { architect: 'arch/m', builder: 'build/m', worker: 'work/m', chat: 'chat/m' }
const FAIL = { exitCode: 1, stdout: 'error TS2322: bad', stderr: '', timedOut: false }
const typecheck = CHECKS[1]!.command
const install = CHECKS[0]!.command

function setup(opts: { answers: Parameters<typeof fakeAi>[0]; build?: object; aiOff?: boolean }) {
  let t = 5_000_000
  const now = () => t
  const sandbox = new FakeSandbox()
  const store = new MemoryJobStore({ mode: 'ai', prompt: 'a small shop', ...opts.build }, now)
  const { ai, calls } = fakeAi(opts.answers)
  const deps = { provider: fakeProvider(sandbox), store, files: async () => starter, ai: opts.aiOff ? undefined : { client: ai, models }, now }
  const advance = () => { t += 1000; return advanceBuild(deps, 'b1') }
  const run = async (max = 40) => {
    for (let i = 0; i < max; i++) {
      const r = await advance()
      if (r.state === 'done') return r
    }
    throw new Error('did not finish')
  }
  return { sandbox, store, calls, deps, advance, run }
}

describe('AI build', () => {
  it('plans, writes, builds, checks and saves a version', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    const r = await s.run()
    expect(r).toMatchObject({ state: 'done', status: 'succeeded' })
    expect(s.calls.map((c) => c.model)).toEqual(['arch/m', 'build/m'])
    expect(s.store.statuses).toEqual(expect.arrayContaining(['planning', 'generating', 'building', 'checking']))
    expect(s.store.events.some((e) => e.type === 'log' && (e.payload.blueprint as { name?: string } | undefined)?.name === 'Shop')).toBe(true)
    expect(s.sandbox.files.get('src/App.tsx')).toBe(APP_V1)
    expect(s.store.versions).toHaveLength(1)
    expect(s.store.versions[0]?.files?.find((f) => f.path === 'src/App.tsx')?.content).toBe(APP_V1)
    expect(s.store.versions[0]?.summary).toBe('A small shop.')
    expect(s.store.settled[0]).toMatchObject({ finalStatus: 'succeeded', actualCredits: 2 })
    expect(s.store.settled[0]?.breakdown).toMatchObject({ tokensIn: 2000, tokensOut: 1000, fixRounds: 0, version: 1 })
    expect(s.sandbox.killCount).toBe(1)
  })

  it('creates no sandbox before the code exists (no sandbox cost while the model works)', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    await s.advance()
    await s.advance()
    expect(s.deps.provider.creates).toBe(0)
    await s.advance()
    expect(s.deps.provider.creates).toBe(1)
  })

  it.each([
    ['quota', new AiError('ai_quota', 402, 'no credit'), 'ai_quota'],
    ['bad key', new AiError('ai_unauthorized', 401), 'ai_unauthorized'],
    ['model id', new AiError('ai_model_rejected', 404, 'no such model'), 'ai_model_rejected'],
    ['busy', new AiError('ai_rate_limited', 429), 'ai_rate_limited'],
  ])('a failed model call (%s) ends with the real reason and a full refund', async (_n, err, code) => {
    const s = setup({ answers: [err] })
    const r = await s.run()
    expect(r).toMatchObject({ status: 'failed', errorCode: code })
    expect(s.store.settled[0]).toMatchObject({ actualCredits: 0, sandboxSeconds: 0 })
    expect(s.deps.provider.creates).toBe(0)
    expect(s.store.events.find((e) => e.type === 'log')?.payload.detail).toContain(code)
  })

  it('an unusable plan or file answer is a clear failure with a refund', async () => {
    expect(await setup({ answers: [JSON.stringify({ name: 'x' })] }).run()).toMatchObject({ errorCode: 'ai_bad_output' })
    // the code writer gets ONE more try with a smaller job; two unusable answers in a row fail the build
    const s = setup({ answers: [SPEC, filesJson({ 'package.json': '{}' }), filesJson({ 'package.json': '{}' })] })
    expect(await s.run()).toMatchObject({ errorCode: 'ai_bad_output' })
    expect(s.store.settled[0]?.actualCredits).toBe(0)
    expect(s.store.events.some((e) => String(e.payload.detail).includes('[write (second try)]'))).toBe(true)
  })

  it('a cut-off first answer from the code writer is retried once, smaller, and the build goes on', async () => {
    const cut = new AiError('ai_truncated', undefined, 'cut', { promptTokens: 500, completionTokens: 16000, costUsd: 0.02 })
    const s = setup({ answers: [SPEC, cut, filesJson({ 'src/App.tsx': APP_V1 })] })
    expect(await s.run()).toMatchObject({ status: 'succeeded' })
    expect(s.calls.map((c) => c.model)).toEqual(['arch/m', 'build/m', 'build/m'])
    expect(s.store.settled[0]?.breakdown).toMatchObject({ tokensOut: expect.any(Number) })
  })

  it('without model access an AI build refunds cleanly', async () => {
    const s = setup({ answers: [], aiOff: true })
    expect(await s.run()).toMatchObject({ status: 'failed', errorCode: 'ai_unavailable' })
    expect(s.store.settled[0]?.actualCredits).toBe(0)
  })

  it('a stop request before the model is called costs nothing', async () => {
    const s = setup({ answers: [SPEC], build: { stopRequested: true } })
    expect(await s.run()).toMatchObject({ status: 'stopped' })
    expect(s.calls).toHaveLength(0)
  })

  it('records usage in the database so later steps and the settle see it', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    await s.advance()
    expect(s.store.usage).toMatchObject({ tokensIn: 1000, tokensOut: 500 })
    await s.advance()
    expect(s.store.usage).toMatchObject({ tokensIn: 2000, tokensOut: 1000 })
  })
})

describe('automatic repair rounds', () => {
  it('repairs a failed type check once, writes only changed files, and re-runs from the type check', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 }), filesJson({ 'src/App.tsx': APP_V2 })] })
    let typechecks = 0
    s.sandbox.script.set(typecheck, async () => (++typechecks === 1 ? FAIL : { exitCode: 0, stdout: 'ok', stderr: '', timedOut: false }))
    const r = await s.run()
    expect(r).toMatchObject({ status: 'succeeded' })
    expect(s.calls.map((c) => c.model)).toEqual(['arch/m', 'build/m', 'work/m'])
    expect(s.sandbox.files.get('src/App.tsx')).toBe(APP_V2)
    expect(s.sandbox.commands.filter((c) => c === typecheck)).toHaveLength(2)
    expect(s.sandbox.commands.filter((c) => c === install)).toHaveLength(1)
    expect(s.store.events.filter((e) => e.type === 'fix').map((e) => e.payload.state)).toEqual(['running', 'applied'])
    expect(s.store.settled[0]?.breakdown).toMatchObject({ fixRounds: 1 })
    expect(s.store.versions[0]?.files?.find((f) => f.path === 'src/App.tsx')?.content).toBe(APP_V2)
    expect(s.store.statuses).toContain('fixing')
  })

  it('type check, lint and build all failing cost ONE repair round: one combined repair call, and the checks run again after it', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 }), filesJson({ 'src/App.tsx': APP_V2 })] })
    // each of the three fails the first time it runs and passes after the repair
    for (const cmd of [typecheck, CHECKS[2]!.command, CHECKS[3]!.command]) {
      let n = 0
      s.sandbox.script.set(cmd, async () => (++n === 1 ? { ...FAIL, stdout: `error in ${cmd}` } : { exitCode: 0, stdout: 'ok', stderr: '', timedOut: false }))
    }
    const r = await s.run()
    expect(r).toMatchObject({ status: 'succeeded' })
    expect(s.store.settled[0]?.breakdown).toMatchObject({ fixRounds: 1 })
    expect(s.calls.map((c) => c.model)).toEqual(['arch/m', 'build/m', 'work/m']) // blueprint, code, ONE repair
    const repairPrompt = s.calls[2]?.messages[1]?.content ?? ''
    for (const step of ['typecheck', 'lint', 'build']) expect(repairPrompt).toContain(`=== ${step} ===`)
    // the three checks ran BEFORE the one repair, not one per round
    const firstRepairAt = s.sandbox.commands.indexOf(CHECKS[3]!.command)
    expect(firstRepairAt).toBeGreaterThan(-1)
    const fixEvents = s.store.events.filter((e) => e.type === 'fix')
    expect(fixEvents.map((e) => e.payload.state)).toEqual(['running', 'applied'])
    expect(fixEvents[0]?.payload.steps).toEqual(['typecheck', 'lint', 'build'])
  })

  it('a failing build alone (type check and lint passed) is one repair too, and the smoke test is not run before the repair', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 }), filesJson({ 'src/App.tsx': APP_V2 })] })
    let n = 0
    const build = CHECKS[3]!.command
    s.sandbox.script.set(build, async () => (++n === 1 ? FAIL : { exitCode: 0, stdout: 'ok', stderr: '', timedOut: false }))
    expect(await s.run()).toMatchObject({ status: 'succeeded' })
    expect(s.store.settled[0]?.breakdown).toMatchObject({ fixRounds: 1 })
    const order = s.sandbox.commands
    expect(order.indexOf(build)).toBeGreaterThan(-1)
    expect(order.slice(0, order.indexOf(build) + 1).some((c) => c === CHECKS[4]!.command)).toBe(false)
  })

  it('a failure of our own machinery ([platform]) is never sent to the model: the build ends, refunded, with a clear reason', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    s.sandbox.script.set(CHECKS[4]!.command, { exitCode: 1, stdout: '', stderr: '[platform] the page has no root element', timedOut: false })
    const r = await s.run()
    expect(r).toMatchObject({ status: 'failed', errorCode: 'internal_error' })
    expect(s.calls.map((c) => c.model)).toEqual(['arch/m', 'build/m']) // no repair call
    expect(s.store.settled[0]?.actualCredits).toBe(0)
    expect(s.store.events.some((e) => e.payload.reason === 'platform_check_failed')).toBe(true)
  })

  it('gives up after 3 rounds, refunds everything and says how many were used', async () => {
    // repairs 1 and 2: the worker alone; before repair 3 the architect gives one short piece of advice
    const answers = [SPEC, filesJson({ 'src/App.tsx': APP_V1 }), filesJson({ 'src/App.tsx': `// try 1\n${APP_V1}` }), filesJson({ 'src/App.tsx': `// try 2\n${APP_V1}` }), JSON.stringify({ advice: 'Check the prop types.' }), filesJson({ 'src/App.tsx': `// try 3\n${APP_V1}` })]
    const s = setup({ answers })
    s.sandbox.script.set(typecheck, FAIL)
    const r = await s.run()
    expect(r).toMatchObject({ status: 'failed', errorCode: 'check_failed:typecheck' })
    expect(s.calls.map((c) => c.model)).toEqual(['arch/m', 'build/m', 'work/m', 'work/m', 'arch/m', 'work/m'])
    expect(s.calls.filter((c) => c.model === 'arch/m')).toHaveLength(2) // the blueprint and the one piece of advice
    expect(s.store.settled[0]).toMatchObject({ actualCredits: 0 })
    expect(s.store.settled[0]?.breakdown).toMatchObject({ fixRounds: 3 })
    expect(s.store.versions).toHaveLength(0)
    expect(s.sandbox.killCount).toBe(1)
    expect(s.store.events.some((e) => String(e.payload.detail).includes('no more repairs'))).toBe(true)
  })

  it('never asks the model to fix a failed install (it cannot change packages)', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    s.sandbox.script.set(install, FAIL)
    expect(await s.run()).toMatchObject({ status: 'failed', errorCode: 'check_failed:install' })
    expect(s.calls).toHaveLength(2)
  })

  it('a repair that touches forbidden files fails the build with a refund', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 }), filesJson({ 'scripts/smoke.mjs': 'process.exit(0)' })] })
    s.sandbox.script.set(typecheck, FAIL)
    expect(await s.run()).toMatchObject({ status: 'failed', errorCode: 'ai_bad_output' })
    expect(s.store.settled[0]?.actualCredits).toBe(0)
    expect(s.sandbox.killCount).toBe(1)
  })

  it('stops repairing when the model budget is spent', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    s.sandbox.script.set(typecheck, FAIL)
    await s.advance(); await s.advance(); await s.advance() // plan, write, sandbox
    s.store.rec.tokensIn = LIMITS.ai.maxTotalTokensPerBuild
    await s.advance() // install
    const r = await s.run()
    expect(r).toMatchObject({ status: 'failed', errorCode: 'ai_budget_exceeded' })
    expect(s.store.settled[0]?.actualCredits).toBe(0)
  })

  it('starter builds never call a model, even when checks fail', async () => {
    const s = setup({ answers: [], build: { mode: 'starter' } })
    s.sandbox.script.set(typecheck, FAIL)
    expect(await s.run()).toMatchObject({ status: 'failed', errorCode: 'check_failed:typecheck' })
    expect(s.calls).toHaveLength(0)
  })
})

describe('edit builds and versions', () => {
  const current = [...starter.filter((f) => f.path !== 'src/App.tsx'), { path: 'src/App.tsx', content: APP_V1 }]

  it('starts from the current version, calls the model once, and saves a new version', async () => {
    const s = setup({ answers: [filesJson({ 'src/App.tsx': APP_V2 })], build: { kind: 'edit', prompt: 'make it blue', reservedCredits: 1 } })
    s.store.currentFiles = current
    const r = await s.run()
    expect(r).toMatchObject({ status: 'succeeded' })
    expect(s.calls).toHaveLength(1)
    expect(s.calls[0]?.messages[1]?.content).toContain('make it blue')
    expect(s.sandbox.files.get('src/App.tsx')).toBe(APP_V2)
    expect(s.store.settled[0]).toMatchObject({ actualCredits: 1 })
    expect(s.store.versions[0]?.summary).toBe('make it blue')
  })

  it('an edit without any existing version fails with a refund', async () => {
    const s = setup({ answers: [], build: { kind: 'edit', prompt: 'x' } })
    expect(await s.run()).toMatchObject({ status: 'failed', errorCode: 'no_version' })
    expect(s.store.settled[0]?.actualCredits).toBe(0)
  })

  it('a success whose version cannot be saved is NOT a success: refund, no charge', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    s.store.failVersion = true
    const r = await s.run()
    expect(r).toMatchObject({ status: 'failed', errorCode: 'internal_error' })
    expect(s.store.settled).toHaveLength(1)
    expect(s.store.settled[0]?.actualCredits).toBe(0)
  })

  it('starter builds also leave a version behind', async () => {
    const s = setup({ answers: [], build: { mode: 'starter' } })
    expect(await s.run()).toMatchObject({ status: 'succeeded' })
    expect(s.store.versions).toHaveLength(1)
    expect(s.store.versions[0]?.files?.some((f) => f.path === 'src/App.tsx')).toBe(true)
  })
})

describe('preview capture', () => {
  const PAGE = '<!doctype html><html><body><div id="root"></div><script type="module">1</script></body></html>'
  const run = async (prepare?: (s: ReturnType<typeof setup>) => void) => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    prepare?.(s)
    const r = await s.run()
    return { s, r }
  }
  const details = (s: ReturnType<typeof setup>) => s.store.events.filter((e) => e.type === 'log').map((e) => String(e.payload.detail))

  it('packs and keeps the built page after the last check, before the sandbox is deleted', async () => {
    const { s, r } = await run((x) => x.sandbox.files.set('dist/preview.html', PAGE))
    expect(r).toMatchObject({ status: 'succeeded' })
    expect(s.store.previews).toEqual([PAGE])
    expect(details(s).some((d) => d.startsWith('preview captured'))).toBe(true)
    expect(s.sandbox.commands.at(-1)).toBe('node scripts/pack-preview.mjs')
    expect(s.sandbox.killCount).toBe(1)
  })

  it.each([
    ['the packer fails', (x: ReturnType<typeof setup>) => x.sandbox.script.set('node scripts/pack-preview.mjs', { exitCode: 2, stdout: 'PREVIEW SKIPPED: too large', stderr: '', timedOut: false }), 'packer exit 2'],
    ['no file comes back', () => undefined, 'no preview file'],
    ['the page is not an app', (x: ReturnType<typeof setup>) => x.sandbox.files.set('dist/preview.html', '<html>nothing</html>'), 'no root element'],
    ['the page is too large', (x: ReturnType<typeof setup>) => x.sandbox.files.set('dist/preview.html', `<div id="root"></div>${'x'.repeat(LIMITS.output.maxPreviewBytes)}`), 'too large'],
  ])('a build is still a success when %s, it just has no preview', async (_n, prepare, why) => {
    const { s, r } = await run(prepare)
    expect(r).toMatchObject({ status: 'succeeded' })
    expect(s.store.previews).toHaveLength(0)
    expect(s.store.settled[0]).toMatchObject({ finalStatus: 'succeeded', actualCredits: 2 })
    expect(details(s).some((d) => d.includes('preview not captured') && d.includes(why))).toBe(true)
    expect(s.store.versions).toHaveLength(1)
  })

  it('never captures a preview for a build that failed', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    s.sandbox.files.set('dist/preview.html', PAGE)
    s.sandbox.script.set(CHECKS[3]!.command, { exitCode: 1, stdout: 'build error', stderr: '', timedOut: false })
    await s.run()
    expect(s.store.previews).toHaveLength(0)
    expect(s.sandbox.commands).not.toContain('node scripts/pack-preview.mjs')
  })

  it('a failing store write for the preview does not fail the build', async () => {
    const s = setup({ answers: [SPEC, filesJson({ 'src/App.tsx': APP_V1 })] })
    s.sandbox.files.set('dist/preview.html', PAGE)
    s.store.savePreview = async () => { throw new Error('db down') }
    expect(await s.run()).toMatchObject({ status: 'succeeded' })
  })
})
