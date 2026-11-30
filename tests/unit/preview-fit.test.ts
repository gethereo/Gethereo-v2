import { describe, expect, it } from 'vitest'
import { DEVICES, NATIVE_BELOW, previewFit } from '../../src/lib/preview'

describe('previewFit', () => {
  it('shows a real phone screen as it is, never a tiny scaled page', () => {
    expect(previewFit(390, 1280)).toEqual({ native: true, scale: 1 })
    expect(previewFit(NATIVE_BELOW - 1, 1280)).toEqual({ native: true, scale: 1 })
    expect(previewFit(0, 1280)).toEqual({ native: true, scale: 1 })
  })
  it('lays a desktop page out at 1280 px and scales it down to the area, so it never overflows', () => {
    expect(previewFit(960, 1280)).toEqual({ native: false, scale: 0.75 })
    expect(previewFit(1280, 1280).scale).toBe(1)
  })
  it('never scales up', () => {
    expect(previewFit(1800, 1280).scale).toBe(1)
    expect(previewFit(900, 390).scale).toBe(1)
  })
  it('knows the three device widths', () => {
    expect(DEVICES.map((d) => d.width)).toEqual([390, 820, 1280])
  })
})
