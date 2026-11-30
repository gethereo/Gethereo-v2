import { describe, expect, it } from 'vitest'
import en from '../../src/i18n/en.json'
import tr from '../../src/i18n/tr.json'
import { pickLocaleFromHeader, translate } from '../../src/i18n'

describe('i18n', () => {
  it('en and tr have identical keys', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort())
  })
  it('no empty strings', () => {
    for (const v of [...Object.values(en), ...Object.values(tr)]) expect(v.trim()).not.toBe('')
  })
  it('picks Turkish from a Turkish browser', () => {
    expect(pickLocaleFromHeader('tr-TR,tr;q=0.9,en;q=0.8')).toBe('tr')
  })
  it('falls back to English for other languages and missing header', () => {
    expect(pickLocaleFromHeader('de-DE,de;q=0.9')).toBe('en')
    expect(pickLocaleFromHeader(null)).toBe('en')
  })
  it('respects q weights', () => {
    expect(pickLocaleFromHeader('en;q=0.5,tr;q=0.9')).toBe('tr')
  })
  it('translates', () => {
    expect(translate('tr', 'nav.login')).toBe('Giriş yap')
  })
  it('never promises "unlimited" or compares with competitors', () => {
    for (const v of [...Object.values(en), ...Object.values(tr)]) {
      expect(v.toLowerCase()).not.toMatch(/unlimited|sınırsız|lovable|better than/)
    }
  })
})
