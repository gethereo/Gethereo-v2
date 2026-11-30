import { useRouter } from '@tanstack/react-router'
import { LOCALES, type Locale } from '~/i18n'
import { useLocale, useT } from '~/i18n/context'
import { setLocale } from '~/server/locale'
import { cn } from '~/lib/utils'

export function LanguageSwitch() {
  const current = useLocale()
  const t = useT()
  const router = useRouter()

  async function choose(next: Locale) {
    if (next === current) return
    await setLocale({ data: next })
    await router.invalidate()
  }

  return (
    <div role="group" aria-label={t('nav.language')} className="flex rounded-md border bg-card p-0.5 text-xs font-medium">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => void choose(l)}
          aria-pressed={l === current}
          className={cn(
            'rounded px-2.5 py-1.5 uppercase',
            l === current ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
