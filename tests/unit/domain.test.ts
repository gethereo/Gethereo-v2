import { describe, expect, it } from 'vitest'
import { challengeRecord, checkCustomDomain } from '../../src/lib/domain'

describe('checkCustomDomain', () => {
  it('cleans what people type', () => {
    for (const [input, host] of [['siteniz.com', 'siteniz.com'], ['  HTTPS://www.Siteniz.com/path?x=1 ', 'www.siteniz.com'], ['app.siteniz.com.', 'app.siteniz.com'], ['siteniz.com:8080', 'siteniz.com'], ['xn--bcher-kva.example.org', 'xn--bcher-kva.example.org']] as const)
      expect(checkCustomDomain(input)).toEqual({ ok: true, hostname: host })
  })
  it('refuses our own names, so nobody can attach a gethereo.com name', () => {
    for (const d of ['gethereo.com', 'beta.gethereo.com', 'evil.beta.GETHEREO.com', 'https://gethereo.com/x']) expect(checkCustomDomain(d)).toEqual({ ok: false, code: 'ours' })
    expect(checkCustomDomain('notgethereo.com').ok).toBe(true)
    expect(checkCustomDomain('gethereo.com.evil.test').ok).toBe(false)
  })
  it('refuses IP addresses, local names, and malformed hosts', () => {
    expect(checkCustomDomain('192.168.1.1')).toEqual({ ok: false, code: 'ip_address' })
    expect(checkCustomDomain('[::1]')).toEqual({ ok: false, code: 'ip_address' })
    expect(checkCustomDomain('localhost')).toEqual({ ok: false, code: 'local_name' })
    expect(checkCustomDomain('printer.local')).toEqual({ ok: false, code: 'local_name' })
    for (const d of ['nodot', '-bad.com', 'bad-.com', 'a..com', 'sp ace.com', 'under_score.com', 'site.c', 'site.123']) expect(checkCustomDomain(d).ok).toBe(false)
    expect(checkCustomDomain('')).toEqual({ ok: false, code: 'empty' })
    expect(checkCustomDomain('a'.repeat(250) + '.com')).toEqual({ ok: false, code: 'too_long' })
  })
  it('builds the proof record', () => {
    expect(challengeRecord('siteniz.com', 'abc123')).toEqual({ type: 'TXT', name: '_gethereo-challenge.siteniz.com', value: 'gethereo-verify=abc123' })
  })
})
