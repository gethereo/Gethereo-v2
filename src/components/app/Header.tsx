import { Link, useRouter } from '@tanstack/react-router'
import { useT } from '~/i18n/context'
import { signOut } from '~/server/auth'
import { LanguageSwitch } from './LanguageSwitch'
import { Button } from '~/components/ui/button'

type Props = { signedIn?: boolean; balance?: number | null }

export function Header({ signedIn = false, balance = null }: Props) {
  const t = useT()
  const router = useRouter()

  async function logout() {
    await signOut()
    await router.navigate({ to: '/login' })
    await router.invalidate()
  }

  return (
    <header className="hairline-b sticky top-0 z-30 border-b-0 bg-background/70 backdrop-blur-xl">
    <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-4">
        <Link to="/" className="inline-flex items-center gap-2.5 font-display text-[13px] font-semibold uppercase tracking-[0.22em]">
          <img src="/icons/favicon-48.png" alt="" width={26} height={26} className="size-[26px] rounded-lg shadow-[0_0_20px_-3px_var(--primary)]" />
          <span className="hidden min-[430px]:inline">{t('brand')}</span>
        </Link>
        <Link to="/pricing" className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline">
          {t('nav.pricing')}
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('gh:palette'))}
          aria-label={t('palette.title')}
          className="num hidden h-9 items-center gap-1.5 rounded-md border bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
        >
          <span aria-hidden>⌘</span>K
        </button>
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
        </div>
    </header>
  )
}
