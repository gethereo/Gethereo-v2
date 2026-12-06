import { describe, expect, it } from 'vitest'
import { filterPalette } from '../../src/lib/palette-commands'

const items = [
  { id: 'a', label: 'Projeler' },
  { id: 'b', label: 'Yeni proje' },
  { id: 'c', label: 'Kredi sayfası', hint: 'fiyat bakiye' },
]
describe('filterPalette', () => {
  it('keeps everything for an empty query', () => expect(filterPalette(items, '  ')).toHaveLength(3))
  it('needs every word to match, in the label or the hint', () => {
    expect(filterPalette(items, 'proje').map((i) => i.id)).toEqual(['a', 'b'])
    expect(filterPalette(items, 'kredi bakiye').map((i) => i.id)).toEqual(['c'])
    expect(filterPalette(items, 'xyz')).toEqual([])
  })
  it('puts a label that starts with the query first', () => expect(filterPalette(items, 'yeni')[0]?.id).toBe('b'))
})
