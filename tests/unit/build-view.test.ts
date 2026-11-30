import { describe, expect, it } from 'vitest'
import { deriveFixes, deriveSteps, describeError, lastDetail, receiptText } from '../../src/lib/build-view'
import { createZip, treeRows, zipName } from '../../src/lib/zip'
import { unzipSync, strFromU8 } from 'fflate'

const ev = (seq: number, id: string, state: string, extra = {}) => ({ seq, type: 'check', payload: { id, state, ...extra } })
const state = (steps: ReturnType<typeof deriveSteps>) => steps.map((s) => `${s.id}:${s.state}`).join(' ')

describe('deriveSteps', () => {
  it('a new build waits with the sandbox running', () => {
    expect(state(deriveSteps({ status: 'queued', stepIndex: 0, errorCode: null }, []))).toBe(
      'sandbox:running install:pending typecheck:pending lint:pending build:pending smoke:pending')
  })
  it('shows finished and running steps with durations', () => {
    const steps = deriveSteps({ status: 'checking', stepIndex: 2, errorCode: null }, [
      ev(1, 'install', 'running'), ev(2, 'install', 'passed', { durationMs: 41000 }), ev(3, 'typecheck', 'running'), ev(4, 'typecheck', 'passed', { durationMs: 5200 }), ev(5, 'lint', 'running'),
    ])
    expect(state(steps)).toBe('sandbox:passed install:passed typecheck:passed lint:running build:pending smoke:pending')
    expect(steps[1]?.durationMs).toBe(41000)
  })
  it('a failed check shows its log and the rest stay pending', () => {
    const steps = deriveSteps({ status: 'failed', stepIndex: 1, errorCode: 'check_failed:typecheck' }, [
      ev(1, 'install', 'passed'), ev(2, 'typecheck', 'failed', { log: 'error TS2322' }),
    ])
    expect(state(steps)).toBe('sandbox:passed install:passed typecheck:failed lint:pending build:pending smoke:pending')
    expect(steps[2]?.log).toContain('TS2322')
  })
  it('a stop while a step runs does not leave it spinning', () => {
    const steps = deriveSteps({ status: 'stopped', stepIndex: 1, errorCode: null }, [ev(1, 'typecheck', 'running')])
    expect(steps.find((s) => s.id === 'typecheck')?.state).toBe('failed')
  })
  it('a sandbox that never started is the failed step', () => {
    expect(deriveSteps({ status: 'failed', stepIndex: 0, errorCode: 'sandbox_unavailable' }, [])[0]?.state).toBe('failed')
  })
  it('a finished good build shows everything passed', () => {
    const events = ['install', 'typecheck', 'lint', 'build', 'smoke'].map((id, i) => ev(i, id, 'passed'))
    expect(state(deriveSteps({ status: 'succeeded', stepIndex: 4, errorCode: null }, events))).toBe(
      'sandbox:passed install:passed typecheck:passed lint:passed build:passed smoke:passed')
  })
  it('uses the latest event per step regardless of arrival order', () => {
    const steps = deriveSteps({ status: 'checking', stepIndex: 1, errorCode: null }, [ev(2, 'install', 'passed'), ev(1, 'install', 'running')])
    expect(steps[1]?.state).toBe('passed')
  })
})

describe('describeError', () => {
  it('names the failed step', () => {
    expect(describeError('check_failed:lint')).toEqual({ key: 'check_failed', step: 'lint' })
  })
  it('maps known codes and hides unknown ones', () => {
    expect(describeError('sandbox_lost').key).toBe('sandbox_lost')
    expect(describeError('files_rejected:path_traversal').key).toBe('files_rejected')
    expect(describeError('something weird').key).toBe('unknown')
    expect(describeError(null).key).toBe('unknown')
  })
})

describe('receiptText', () => {
  it('lists every step and the money lines', () => {
    const text = receiptText({ id: 'abcdef1234567', status: 'failed', estimated: 2, reserved: 2, charged: 0, refunded: 2, sandboxSeconds: 75,
      steps: deriveSteps({ status: 'failed', stepIndex: 1, errorCode: 'check_failed:typecheck' }, [ev(1, 'install', 'passed', { durationMs: 41000 })]) })
    expect(text).toContain('abcdef12')
    expect(text).toContain('install    passed   41.0s')
    expect(text).toMatch(/refunded\s+2/)
    expect(text).toMatch(/charged\s+0/)
    expect(text).toContain('75s')
  })
})

describe('provider errors on the receipt', () => {
  it('knows every sandbox error code', () => {
    for (const k of ['sandbox_rejected', 'sandbox_unauthorized', 'sandbox_quota', 'sandbox_rate_limited', 'sandbox_start_timeout', 'sandbox_start_failed', 'sandbox_network'])
      expect(describeError(k).key).toBe(k)
  })
  it('marks the sandbox step failed for these codes', () => {
    expect(deriveSteps({ status: 'failed', stepIndex: 0, errorCode: 'sandbox_rejected' }, [])[0]?.state).toBe('failed')
  })
  it('finds the latest technical detail', () => {
    expect(lastDetail([{ type: 'log', payload: { detail: 'old' } }, { type: 'status', payload: {} }, { type: 'log', payload: { detail: 'HTTP 400: nope' } }])).toBe('HTTP 400: nope')
    expect(lastDetail([])).toBeUndefined()
  })
  it('the copied receipt carries the error and the detail', () => {
    const text = receiptText({ id: 'abcdef12', status: 'failed', estimated: 2, reserved: 2, charged: 0, refunded: 2, sandboxSeconds: 0, steps: [], errorCode: 'sandbox_rejected', detail: 'http_error: HTTP 400: nope' })
    expect(text).toContain('error      sandbox_rejected')
    expect(text).toContain('detail     http_error: HTTP 400: nope')
  })
})

const st = (_type: string, status: string, seq = 0) => ({ seq, type: 'status', payload: { status } })
describe('AI build steps', () => {
  const ai = (status: string, errorCode: string | null = null, stepIndex = 0, kind = 'create') => ({ status, stepIndex, errorCode, mode: 'ai', kind })
  it('shows plan and write before the sandbox', () => {
    expect(state(deriveSteps(ai('planning'), [st('status', 'planning', 1)]))).toBe(
      'plan:running write:pending sandbox:pending install:pending typecheck:pending lint:pending build:pending smoke:pending')
    expect(state(deriveSteps(ai('generating'), [st('status', 'planning', 1), st('status', 'generating', 2)]))).toBe(
      'plan:passed write:running sandbox:pending install:pending typecheck:pending lint:pending build:pending smoke:pending')
  })
  it('an edit has no plan step', () => {
    expect(deriveSteps(ai('generating', null, 0, 'edit'), [st('status', 'generating', 1)]).map((s) => s.id)).toEqual(['write', 'sandbox', 'install', 'typecheck', 'lint', 'build', 'smoke'])
  })
  it('a model failure marks the step that was running as failed', () => {
    expect(state(deriveSteps(ai('failed', 'ai_quota'), [st('status', 'planning', 1)])).startsWith('plan:failed write:pending')).toBe(true)
    expect(state(deriveSteps(ai('failed', 'ai_bad_output'), [st('status', 'generating', 1)])).startsWith('plan:passed write:failed')).toBe(true)
  })
  it('after the sandbox exists plan and write are done', () => {
    expect(state(deriveSteps(ai('checking', null, 1), [st('status', 'building', 3), ev(4, 'install', 'passed')])).startsWith('plan:passed write:passed sandbox:passed install:passed')).toBe(true)
  })
  it('starter builds keep the old five-step view', () => {
    expect(deriveSteps({ status: 'queued', stepIndex: 0, errorCode: null, mode: 'starter' }, []).map((s) => s.id)[0]).toBe('sandbox')
  })
})

describe('repair rounds', () => {
  it('lists each round once with its latest state', () => {
    const fx = (seq: number, round: number, state: string) => ({ seq, type: 'fix', payload: { round, step: 'typecheck', state } })
    expect(deriveFixes([fx(1, 1, 'running'), fx(2, 1, 'applied'), fx(3, 2, 'running')])).toEqual([
      { round: 1, step: 'typecheck', state: 'applied' }, { round: 2, step: 'typecheck', state: 'running' }])
    expect(deriveFixes([])).toEqual([])
  })
  it('knows the model error codes', () => {
    for (const k of ['ai_quota', 'ai_bad_output', 'ai_truncated', 'ai_budget_exceeded', 'no_version']) expect(describeError(k).key).toBe(k)
  })
})

describe('zip and tree helpers', () => {
  const files = [{ path: 'src/App.tsx', content: 'app ü' }, { path: 'index.html', content: '<html>' }, { path: 'src/lib/a.ts', content: 'a' }]
  it('makes a real zip that unpacks to the same text', () => {
    const out = unzipSync(createZip(files, 'shop'))
    expect(Object.keys(out).sort()).toEqual(['shop/index.html', 'shop/src/App.tsx', 'shop/src/lib/a.ts'])
    expect(strFromU8(out['shop/src/App.tsx']!)).toBe('app ü')
  })
  it('names the download from the project and version', () => {
    expect(zipName('My Cool Shop!', 3)).toBe('my-cool-shop-v3.zip')
    expect(zipName('???', 1)).toBe('project-v1.zip')
  })
  it('orders the tree with folders before files and adds folder rows', () => {
    const rows = treeRows(files.map((f) => f.path))
    expect(rows.map((r) => `${r.depth}${r.isFile ? 'f' : 'd'}:${r.path}`)).toEqual(['0d:src', '1d:src/lib', '2f:src/lib/a.ts', '1f:src/App.tsx', '0f:index.html'])
  })
})

import { buildProgress, derivePhases, formatTokens } from '../../src/lib/build-view'
describe('process monitor logic', () => {
  const steps = (status: string, events: { seq: number; type: string; payload: Record<string, unknown> }[], mode = 'ai', kind = 'create', stepIndex = 0, errorCode: string | null = null) => deriveSteps({ status, stepIndex, errorCode, mode, kind }, events)
  it('progress grows with real steps and is 100 only when the build succeeded', () => {
    const early = steps('planning', [st('status', 'planning', 1)])
    const mid = steps('checking', [st('status', 'planning', 1), st('status', 'generating', 2), st('status', 'building', 3), ev(4, 'install', 'passed'), ev(5, 'typecheck', 'running')], 'ai', 'create', 1)
    const done = steps('succeeded', ['install', 'typecheck', 'lint', 'build', 'smoke'].map((id, i) => ev(i, id, 'passed')), 'ai', 'create', 4)
    const a = buildProgress(early, 'planning'), b = buildProgress(mid, 'checking')
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(b).toBeLessThan(100)
    expect(buildProgress(done, 'succeeded')).toBe(100)
  })
  it('a failed build keeps the progress it reached and never shows 100', () => {
    const s = steps('failed', [st('status', 'building', 1), ev(2, 'install', 'passed'), ev(3, 'typecheck', 'failed')], 'ai', 'create', 1, 'check_failed:typecheck')
    const p = buildProgress(s, 'failed')
    expect(p).toBeGreaterThan(0)
    expect(p).toBeLessThan(100)
  })
  it('has three phases for a new AI build, two for an edit, one for a starter build', () => {
    expect(derivePhases(steps('queued', []), { status: 'queued', mode: 'ai', kind: 'create' }).map((p) => p.id)).toEqual(['plan', 'design', 'write', 'verify'])
    expect(derivePhases(steps('generating', [], 'ai', 'edit'), { status: 'generating', mode: 'ai', kind: 'edit' }).map((p) => p.id)).toEqual(['write', 'verify'])
    expect(derivePhases(steps('queued', [], 'starter'), { status: 'queued', mode: 'starter', kind: 'create' }).map((p) => p.id)).toEqual(['verify'])
  })
  it('phase states follow the steps: done, running, waiting', () => {
    const s = steps('checking', [st('status', 'planning', 1), st('status', 'generating', 2), st('status', 'building', 3), ev(4, 'install', 'running')], 'ai', 'create', 0)
    expect(derivePhases(s, { status: 'checking', mode: 'ai', kind: 'create' }).map((p) => p.state)).toEqual(['passed', 'passed', 'passed', 'running'])
    const f = steps('failed', [st('status', 'building', 1), ev(2, 'build', 'failed')], 'ai', 'create', 3, 'check_failed:build')
    expect(derivePhases(f, { status: 'failed', mode: 'ai', kind: 'create' }).at(-1)?.state).toBe('failed')
  })
  it('formats token counts', () => {
    expect(formatTokens(0)).toBe('0')
    expect(formatTokens(999)).toBe('999')
    expect(formatTokens(1500)).toBe('1.5k')
    expect(formatTokens(12_400)).toBe('12k')
  })
})

import { lastBlueprint } from '../../src/lib/build-view'
import { blueprintSummary } from '../../src/server/ai/generate'
describe('blueprint in the monitor', () => {
  it('summarises a blueprint and keeps only plain hex colours (nothing else can reach a style)', () => {
    const v = blueprintSummary({ name: 'Shop', summary: 's', screens: ['a', 'b'], files: [{ path: 'src/a.ts', purpose: 'p' }], design: { mood: 'calm luxury', palette: { bg: '#0b0d12', accent: '#4aa3ff', bad: 'red; background:url(x)', worse: 'url(javascript:1)' } } })
    expect(v).toEqual({ name: 'Shop', mood: 'calm luxury', palette: ['#0b0d12', '#4aa3ff'], screens: 2, files: 1 })
  })
  it('works without a design block', () => {
    expect(blueprintSummary({ name: 'Shop', summary: 's', screens: ['a'], files: [{ path: 'src/a.ts', purpose: 'p' }] })).toEqual({ name: 'Shop', palette: [], screens: 1, files: 1 })
  })
  it('reads the newest blueprint from log events and re-checks the colours', () => {
    const ev = [{ type: 'log', payload: { detail: 'blueprint: Shop', blueprint: { name: 'Shop', palette: ['#fff', 'javascript:1'], screens: 2, files: 5 } } }]
    expect(lastBlueprint(ev)).toEqual({ name: 'Shop', mood: undefined, palette: ['#fff'], screens: 2, files: 5 })
    expect(lastBlueprint([{ type: 'log', payload: { detail: 'x' } }])).toBeUndefined()
  })
  it('a blueprint line is never shown as the failure detail', () => {
    expect(lastDetail([{ type: 'log', payload: { detail: 'blueprint: Shop', blueprint: { name: 'Shop', palette: [] } } }])).toBeUndefined()
  })
})
