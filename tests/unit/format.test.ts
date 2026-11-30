import { describe, expect, it } from 'vitest'
import { relativeTime } from '../../src/lib/format'

const NOW = Date.parse('2026-11-30T12:00:00Z')
const ago = (s: number) => new Date(NOW - s * 1000).toISOString()

describe('relativeTime', () => {
  it('says "now" for the last minute', () => expect(relativeTime(ago(20), 'en', NOW)).toMatch(/now|0 seconds/))
  it('counts minutes, hours and days', () => {
    expect(relativeTime(ago(5 * 60), 'en', NOW)).toBe('5 minutes ago')
    expect(relativeTime(ago(2 * 3600), 'en', NOW)).toBe('2 hours ago')
    expect(relativeTime(ago(3 * 86_400), 'en', NOW)).toBe('3 days ago')
  })
  it('speaks Turkish', () => expect(relativeTime(ago(2 * 3600), 'tr', NOW)).toBe('2 saat önce'))
  it('uses the plain date after 30 days and survives bad input', () => {
    expect(relativeTime(ago(40 * 86_400), 'en', NOW)).toMatch(/2026/)
    expect(relativeTime('nonsense', 'en', NOW)).toBe('nonsense')
  })
})
