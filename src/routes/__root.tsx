import { HeadContent, Link, Outlet, Scripts, createRootRoute, useRouter } from '@tanstack/react-router'
import appCss from '~/styles.css?url'
import { LocaleProvider, useT } from '~/i18n/context'
import { translate } from '~/i18n'
import { getLocale } from '~/server/locale'
import { getSession } from '~/server/auth'
import { getTheme } from '~/server/theme'
import { themeAttribute } from '~/lib/theme'
import { Button } from '~/components/ui/button'
import { ToastProvider } from '~/components/ui/toast'
import { OfflineBanner } from '~/components/app/OfflineBanner'

export const Route = createRootRoute({
  beforeLoad: async () => {
    const [locale, session, theme] = await Promise.all([getLocale(), getSession(), getTheme()])
    return { locale, session, theme }
  },
  head: ({ match }) => {
    const locale = match.context?.locale ?? 'en'
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: translate(locale, 'meta.title') },
        { name: 'description', content: translate(locale, 'meta.description') },
      ],
      links: [{ rel: 'stylesheet', href: appCss }],
    }
  },
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: ErrorView,
})

function RootComponent() {
  const { locale, theme } = Route.useRouteContext()
  return (
    <html lang={locale} data-theme={themeAttribute(theme)}>
      <head>
        <HeadContent />
      </head>
      <body>
        <LocaleProvider locale={locale}>
          <ToastProvider>
            <OfflineBanner />
            <Outlet />
          </ToastProvider>
        </LocaleProvider>
        <Scripts />
      </body>
    </html>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center">{children}</main>
}

function NotFound() {
  const t = useT()
  return (
    <Centered>
      <h1 className="text-2xl font-bold">{t('notfound.title')}</h1>
      <p className="text-muted-foreground">{t('notfound.body')}</p>
      <Button asChild>
        <Link to="/">{t('notfound.home')}</Link>
      </Button>
    </Centered>
  )
}

function ErrorView() {
  const t = useT()
  const router = useRouter()
  return (
    <Centered>
      <h1 className="text-2xl font-bold">{t('error.title')}</h1>
      <p className="text-muted-foreground">{t('error.body')}</p>
      <Button onClick={() => void router.invalidate()}>{t('error.retry')}</Button>
    </Centered>
  )
}
