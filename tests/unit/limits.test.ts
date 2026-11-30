import { describe, expect, it } from 'vitest'
import { LIMITS } from '../../src/server/config/limits'
import { PRICES, estimateCredits } from '../../src/server/config/pricing'

describe('limits', () => {
  it('fix rounds are capped at 3', () => {
    expect(LIMITS.maxFixRounds).toBe(3)
  })
  it('every cap is a positive finite number', () => {
    const walk = (o: unknown, path: string) => {
      if (typeof o === 'number') {
        expect(Number.isFinite(o) && o > 0, path).toBe(true)
      } else if (o && typeof o === 'object') {
        for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`)
      }
    }
    walk(LIMITS, 'LIMITS')
  })
  it('the sandbox lives longer than a build, so a build cannot outlive its box', () => {
    expect(LIMITS.sandbox.ttlMs).toBeGreaterThan(LIMITS.build.wallClockMs)
  })
  it('the watchdog waits longer than the build budget', () => {
    expect(LIMITS.watchdog.stuckAfterMs).toBeGreaterThan(LIMITS.build.wallClockMs)
  })
  it('one step cannot be longer than the whole build', () => {
    for (const ms of Object.values(LIMITS.stepTimeoutMs)) expect(ms).toBeLessThanOrEqual(LIMITS.build.wallClockMs)
  })
  it('total output cap fits the file caps', () => {
    expect(LIMITS.output.maxTotalBytes).toBeGreaterThanOrEqual(LIMITS.output.maxFileBytes)
  })
})

describe('pricing', () => {
  it('starts from the v1 prices', () => {
    expect(PRICES).toEqual({ create: 2, edit: 1 })
    expect(estimateCredits('create')).toBe(2)
    expect(estimateCredits('edit')).toBe(1)
  })
})
