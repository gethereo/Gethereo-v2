import { describe, expect, it } from 'vitest'
import { sectorOf } from '../../src/lib/project'

describe('sectorOf', () => {
  it('tags a project by its idea, Turkish and English', () => {
    expect(sectorOf('Lüks Bodrum villaları için emlak portföyü')).toBe('realestate')
    expect(sectorOf('Diş kliniği için online randevu')).toBe('health')
    expect(sectorOf('Kişisel finans takip paneli')).toBe('fintech')
    expect(sectorOf('VIP araç kiralama platformu')).toBe('auto')
    expect(sectorOf('A project management dashboard for a team')).toBe('saas')
    expect(sectorOf('Restaurant menu and table booking')).toBe('food')
  })
  it('falls back to other', () => {
    expect(sectorOf('hello there')).toBe('other')
  })
})
