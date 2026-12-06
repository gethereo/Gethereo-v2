import { useEffect, useMemo } from 'react'

/** A short shower of confetti when a build succeeds: the moment of delight. Skipped for reduced motion (see styles.css). */
export function Burst({ onDone }: { onDone: () => void }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: `${(i * 97) % 100}%`,
        hue: [125, 205, 305, 352, 82][i % 5]!,
        delay: `${(i % 12) * 55}ms`,
        dx: `${((i * 37) % 120) - 60}px`,
      })),
    [],
  )
  useEffect(() => {
    const id = window.setTimeout(onDone, 2600)
    return () => window.clearTimeout(id)
  }, [onDone])
  return (
    <div aria-hidden className="gh-confetti pointer-events-none fixed inset-x-0 top-0 z-50 h-72">
      {pieces.map((c, i) => (
        <span key={i} style={{ left: c.left, backgroundColor: `oklch(0.8 0.2 ${c.hue})`, animationDelay: c.delay, ['--dx' as string]: c.dx }} />
      ))}
    </div>
  )
}
