import { describe, expect, it } from 'vitest'
import { VIBES, vibeSentence, vibeVars } from '../../src/lib/vibes'

describe('vibes', () => {
  it('re-colours the page for a colour and leaves it alone for auto', () => {
    expect(vibeVars('auto')).toEqual({})
    expect(vibeVars('coral')['--primary']).toContain('28')
    expect(Object.keys(vibeVars('violet'))).toContain('--btn')
    expect(VIBES.length).toBe(7)
  })
  it('adds a plain sentence to the idea, only when a colour was chosen', () => {
    expect(vibeSentence('auto', 'x', 'Palette:')).toBe('')
    expect(vibeSentence('cyan', 'cyan', 'Colour palette:')).toBe('\n\nColour palette: cyan')
  })
})
