import { describe, expect, it } from 'vitest'
import { deriveSteps, describeError, lastDetail, receiptText } from '../../src/lib/build-view'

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
