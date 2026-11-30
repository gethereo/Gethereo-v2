import { describe, expect, it } from 'vitest'
import { START, stepTyping, visibleText, type TypeState } from '../../src/lib/typewriter'

const T = ['ab', 'xyz'] as const
const run = (n: number) => {
  let s: TypeState = START
  const seen: string[] = []
  for (let i = 0; i < n; i++) {
    s = stepTyping(s, T).state
    seen.push(`${s.phase}:${visibleText(s, T)}`)
  }
  return seen
}

describe('typing placeholder', () => {
  it('types a hint, holds it, erases it and moves to the next one', () => {
    expect(run(8)).toEqual(['typing:a', 'hold:ab', 'erasing:ab', 'typing:', 'typing:x', 'typing:xy', 'hold:xyz', 'erasing:xyz'])
  })
  it('wraps around to the first hint after the last', () => {
    let s: TypeState = { index: 1, length: 1, phase: 'erasing' }
    s = stepTyping(s, T).state
    expect(s).toEqual({ index: 0, length: 0, phase: 'typing' })
  })
  it('never shows more characters than the hint has', () => {
    let s: TypeState = START
    for (let i = 0; i < 100; i++) {
      s = stepTyping(s, T).state
      expect(visibleText(s, T).length).toBeLessThanOrEqual(3)
    }
  })
})
