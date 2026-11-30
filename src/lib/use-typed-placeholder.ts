import { useEffect, useState } from 'react'
import { START, stepTyping, visibleText, type TypeState } from './typewriter'

/** A placeholder that types itself. Pauses while `active` is false (field focused or has text). Static for reduced motion. */
export function useTypedPlaceholder(texts: readonly string[], active: boolean): string {
  const [state, setState] = useState<TypeState>(START)
  const [reduced, setReduced] = useState(false)
  useEffect(() => setReduced(Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)), [])
  useEffect(() => {
    if (!active || reduced || texts.length === 0) return
    const { state: next, delayMs } = stepTyping(state, texts)
    const id = setTimeout(() => setState(next), delayMs)
    return () => clearTimeout(id)
  }, [state, active, reduced, texts])
  useEffect(() => {
    if (!active) setState(START)
  }, [active])
  if (reduced) return texts[0] ?? ''
  return active ? visibleText(state, texts) || ' ' : texts[0] ?? ''
}
