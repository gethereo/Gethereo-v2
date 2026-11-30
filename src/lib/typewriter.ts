/** Pure state machine for a typing placeholder: type a hint, hold it, erase it, move to the next one. */
export type TypeState = { index: number; length: number; phase: 'typing' | 'hold' | 'erasing' }
export const START: TypeState = { index: 0, length: 0, phase: 'typing' }
export const TIMING = { typeMs: 32, holdMs: 2200, eraseMs: 14, gapMs: 350 }

export function stepTyping(state: TypeState, texts: readonly string[]): { state: TypeState; delayMs: number } {
  const text = texts[state.index % texts.length] ?? ''
  if (state.phase === 'typing') {
    const length = Math.min(text.length, state.length + 1)
    return length >= text.length
      ? { state: { ...state, length, phase: 'hold' }, delayMs: TIMING.typeMs }
      : { state: { ...state, length }, delayMs: TIMING.typeMs }
  }
  if (state.phase === 'hold') return { state: { ...state, phase: 'erasing' }, delayMs: TIMING.holdMs }
  const length = Math.max(0, state.length - 2)
  return length === 0
    ? { state: { index: (state.index + 1) % texts.length, length: 0, phase: 'typing' }, delayMs: TIMING.gapMs }
    : { state: { ...state, length }, delayMs: TIMING.eraseMs }
}

export const visibleText = (state: TypeState, texts: readonly string[]): string => (texts[state.index % texts.length] ?? '').slice(0, state.length)
