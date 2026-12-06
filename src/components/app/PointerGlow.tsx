import { useEffect } from 'react'

/** Tells the card under the pointer where the pointer is, so its light can follow it. One listener for the whole app. */
export function PointerGlow() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('.glass-hover') as HTMLElement | null
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    // where the last press happened: a page change opens from that point like a circle
    const press = (e: PointerEvent) => {
      document.documentElement.style.setProperty('--vt-x', `${e.clientX}px`)
      document.documentElement.style.setProperty('--vt-y', `${e.clientY}px`)
    }
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerdown', press, { passive: true })
    return () => {
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerdown', press)
    }
  }, [])
  return null
}
