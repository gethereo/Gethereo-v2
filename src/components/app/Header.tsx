import { Link, useRouter } from '@tanstack/react-router'
import { useT } from '~/i18n/context'
import { signOut } from '~/server/auth'
import { LanguageSwitch } from './LanguageSwitch'
import { ThemeSwitch } from './ThemeSwitch'
import { getRouteApi } from '@tanstack/react-router'
import { Button } from '~/components/ui/button'

type Props = { signedIn?: boolean; balance?: number | null }

const rootApi = getRouteApi('__root__')

export function Header({ signedIn = false, balance = null }: Props) {
  const t = useT()
  const { theme } = rootApi.useRouteContext()
  const router = useRouter()

  async function logout() {
    await signOut()
    await router.navigate({ to: '/login' })
    await router.invalidate()
  }

  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4">
      <div className="flex items-center gap-4">
        <Link to="/" className="text-lg font-semibold tracking-tight">
          {t('brand')}
        </Link>
        <Link to="/pricing" className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline">
          {t('nav.pricing')}
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <ThemeSwitch theme={theme} />
        <LanguageSwitch />
        {signedIn ? (
          <>
            {balance !== null && (
              <Link
                to="/credits"
                aria-label={`${t('nav.credits')}: ${balance}`}
                className="num inline-flex h-9 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium"
              >
                <span aria-hidden className="size-2 rounded-full bg-primary" />
                {balance}
              </Link>
            )}
            <Button variant="outline" size="sm" onClick={() => void logout()}>
              {t('nav.logout')}
            </Button>
          </>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link to="/login">{t('nav.login')}</Link>
          </Button>
        )}
      </div>
    </header>
  )
}
