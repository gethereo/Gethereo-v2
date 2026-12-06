import { describe, expect, it } from 'vitest'
import { sectorOf } from '../../src/lib/project'

describe('the live sketch follows the field', () => {
  it('picks a different field for different ideas, so the sketch really changes while typing', () => {
    const fields = ['Diş kliniği için randevu sitesi', 'Kişisel finans takip paneli', 'Restoran için menü ve rezervasyon', 'Emlak ilanları platformu'].map(sectorOf)
    expect(new Set(fields).size).toBe(4)
  })
})
