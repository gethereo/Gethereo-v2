import { describe, expect, it } from 'vitest'
import { safeLog, scrubSecrets, tailBytes } from '../../src/server/scrub'

describe('scrubSecrets', () => {
  it('hides common key shapes', () => {
    const fake = 'sk-or-v1-' + 'a'.repeat(30)
    expect(scrubSecrets(`key ${fake} end`)).not.toContain('aaaaaaaa')
    expect(scrubSecrets('Authorization: Bearer abcdefghijklmnop')).toContain('[redacted]')
    expect(scrubSecrets('API_KEY=supersecretvalue123')).toBe('API_KEY=[redacted]')
    expect(scrubSecrets('password: "hunter2hunter2"')).toContain('[redacted]')
  })
  it('hides JWT-looking tokens', () => {
    const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'abcdefghij1234'].join('.')
    expect(scrubSecrets(`token is ${jwt}`)).not.toContain('eyJzdWIi')
  })
  it('leaves normal text alone', () => {
    expect(scrubSecrets('error TS2322: Type string is not assignable')).toBe('error TS2322: Type string is not assignable')
  })
})

describe('tailBytes / safeLog', () => {
  it('keeps the end of long text', () => {
    const out = tailBytes('A'.repeat(1000) + 'THE END', 100)
    expect(out.endsWith('THE END')).toBe(true)
    expect(new TextEncoder().encode(out).length).toBeLessThan(140)
  })
  it('does not cut short text', () => {
    expect(tailBytes('short', 100)).toBe('short')
  })
  it('scrubs and truncates together', () => {
    const out = safeLog('x'.repeat(500) + ' secret=abcdefghijkl', 80)
    expect(out).not.toContain('abcdefghijkl')
  })
})
