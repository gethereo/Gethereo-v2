import { describe, expect, it } from 'vitest'
import { extractPalette } from '../../src/lib/palette'

const page = (css: string) => `<html><head><style type="text/tailwindcss">${css}</style></head><body></body></html>`

describe('extractPalette', () => {
  it('finds the lively colours of a site and skips greys', () => {
    const p = extractPalette(page(':root{--bg:#f7f3ec;--fg:#1b2a30;--muted:#7a8a8f;--accent:#0e5e6f;--warm:#d9822b}'))
    expect(p).toHaveLength(2)
    expect(p).toContain('#d9822b')
    expect(p).toContain('#0e5e6f')
  })
  it('keeps only colours of different hues', () => {
    expect(extractPalette(page(':root{--a:#e11d48;--b:#f43f5e;--c:#fb7185}'))).toHaveLength(1)
  })
  it('returns nothing when there is no stylesheet or only greys', () => {
    expect(extractPalette('<html></html>')).toEqual([])
    expect(extractPalette(page(':root{--a:#111111;--b:#eeeeee}'))).toEqual([])
  })
})
