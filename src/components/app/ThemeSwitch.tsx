import { useRouter } from '@tanstack/react-router'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useT } from '~/i18n/context'
import { nextTheme, type Theme } from '~/lib/theme'
import { setTheme } from '~/server/theme'

const ICONS = { system: Monitor, light: Sun, dark: Moon } as const

/** One tap cycles system, light, dark. The choice is a cookie, so the first paint already has the right colours. */
export function ThemeSwitch({ theme }: { theme: Theme }) {
  const t = useT()
  const router = useRouter()
  const Icon = ICONS[theme]
  return (
    <button
      type="button"
      aria-label={`${t('nav.theme')}: ${t(`theme.${theme}` as 'theme.system')}`}
      title={t(`theme.${theme}` as 'theme.system')}
      onClick={async () => {
        await setTheme({ data: nextTheme(theme) })
        await router.invalidate()
      }}
      className="inline-flex size-9 items-center justify-center rounded-md border bg-card text-muted-foreground hover:text-foreground"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  )
}
