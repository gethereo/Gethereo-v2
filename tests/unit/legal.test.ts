import { describe, expect, it } from 'vitest'
import { LEGAL } from '../../src/i18n/legal'

describe('legal pages', () => {
  it('exist in both languages with the same structure', () => {
    for (const k of ['privacy', 'terms'] as const) {
      expect(LEGAL[k].en.sections.length).toBe(LEGAL[k].tr.sections.length)
      expect(LEGAL[k].en.sections.length).toBeGreaterThanOrEqual(6)
      for (const l of ['en', 'tr'] as const) for (const s of LEGAL[k][l].sections) expect(s.p.length).toBeGreaterThan(0)
    }
  })
  it('say that projects belong to the person and that failed builds are refunded', () => {
    expect(LEGAL.terms.en.sections.map((s) => s.h).join()).toContain('belong to you')
    expect(JSON.stringify(LEGAL.terms.en)).toContain('refunded')
    expect(JSON.stringify(LEGAL.privacy.en)).toContain('OpenRouter')
  })
  it('never use the words the project forbids', () => {
    const all = JSON.stringify(LEGAL).toLowerCase()
    for (const w of ['unlimited', 'sınırsız', 'claude', 'ai-generated', 'better than']) expect(all).not.toContain(w)
  })
})
