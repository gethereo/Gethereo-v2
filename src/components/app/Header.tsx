import { Link } from '@tanstack/react-router'
import { useT } from '~/i18n/context'
import { LanguageSwitch } from './LanguageSwitch'
import { Button } from '~/components/ui/button'

export function Header({ showLogin = true }: { showLogin?: boolean }) {
  const t = useT()
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4">
      <Link to="/" className="text-lg font-semibold tracking-tight">
        {t('brand')}
      </Link>
      <div className="flex items-center gap-2">
        <LanguageSwitch />
        {showLogin && (
          <Button asChild variant="outline" size="sm">
            <Link to="/login">{t('nav.login')}</Link>
          </Button>
        )}
      </div>
    </header>
  )
}
