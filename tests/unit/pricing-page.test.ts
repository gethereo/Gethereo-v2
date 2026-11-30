import { describe, expect, it } from 'vitest'
import en from '../../src/i18n/en.json'
import tr from '../../src/i18n/tr.json'
import { PRICES } from '../../src/server/config/pricing'

describe('credit copy matches the real prices', () => {
  it('never promises unlimited use or compares with others', () => {
    for (const v of [...Object.values(en), ...Object.values(tr)]) expect(v.toLowerCase()).not.toMatch(/unlimited|sınırsız|lovable|better than/)
  })
  it('says the repair limit that the code really enforces', async () => {
    const { LIMITS } = await import('../../src/server/config/limits')
    expect(en['pricing.build.body']).toContain(String(LIMITS.maxFixRounds))
    expect(tr['pricing.build.body']).toContain(String(LIMITS.maxFixRounds))
  })
  it('prices are what the pricing page shows', () => {
    expect(PRICES).toEqual({ create: 2, edit: 1 })
  })
})
