import { describe, expect, it } from 'vitest'
import { nameFromIdea } from '../../src/lib/project'

describe('nameFromIdea', () => {
  it('uses the first line, collapsed', () => {
    expect(nameFromIdea('  A   booking site\nwith more text')).toBe('A booking site')
  })
  it('shortens long names to 60 characters', () => {
    const n = nameFromIdea('x'.repeat(200))
    expect(n.length).toBeLessThanOrEqual(60)
    expect(n.endsWith('…')).toBe(true)
  })
  it('never returns an empty name', () => {
    expect(nameFromIdea('   ')).toBe('Untitled')
  })
})
