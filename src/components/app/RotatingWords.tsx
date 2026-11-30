import { useEffect, useState } from 'react'
import { useT } from '~/i18n/context'

const KEYS = ['hero.words.1', 'hero.words.2', 'hero.words.3', 'hero.words.4', 'hero.words.5'] as const
export const ROTATE_MS = 2500

/** Hero headline with a word that changes every 2.5 s. Static (first word) for people who prefer reduced motion. */
export function RotatingWords() {
  const t = useT()
  const [i, setI] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => setI((n) => (n + 1) % KEYS.length), ROTATE_MS)
    return () => clearInterval(id)
  }, [])
  return (
    <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
      <span className="sr-only">{t('hero.title')}</span>
      <span aria-hidden className="block">
        <span className="block">{t('hero.rotate.lead')}</span>
        <span className="block min-h-[2.5em] sm:min-h-[1.25em]">
          <span key={i} className="gh-word text-gradient-sapphire inline-block">{t(KEYS[i]!)}</span>
        </span>
      </span>
    </h1>
  )
}
