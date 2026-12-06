import { useEffect, useState } from 'react'

/** Text that writes itself in, once, when `animate` is on (a fresh answer). Whole at once for everything else and for reduced motion. */
export function Typed({ text, animate }: { text: string; animate: boolean }) {
  const [n, setN] = useState(animate ? 0 : text.length)
  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(text.length)
      return
    }
    let i = 0
    const id = window.setInterval(() => {
      i += 2
      setN(Math.min(i, text.length))
      if (i >= text.length) window.clearInterval(id)
    }, 14)
    return () => window.clearInterval(id)
  }, [text, animate])
  return (
    <>
      {text.slice(0, n)}
      {n < text.length && <span aria-hidden className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-primary" />}
    </>
  )
}
