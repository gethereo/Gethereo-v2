import { HeadContent, Link, Outlet, Scripts, createRootRoute, useRouter } from '@tanstack/react-router'
import appCss from '~/styles.css?url'
import { LocaleProvider, useT } from '~/i18n/context'
import { translate } from '~/i18n'
import { getLocale } from '~/server/locale'
import { getSession } from '~/server/auth'
import { Button } from '~/components/ui/button'
import { ToastProvider } from '~/components/ui/toast'
import { OfflineBanner } from '~/components/app/OfflineBanner'
import { SessionKeeper } from '~/components/app/SessionKeeper'
import { PointerGlow } from '~/components/app/PointerGlow'
import { CommandPalette } from '~/components/app/CommandPalette'

export const Route = createRootRoute({
  beforeLoad: async () => {
    const [locale, session] = await Promise.all([getLocale(), getSession()])
    return { locale, session }
  },
  head: ({ match }) => {
    const locale = match.context?.locale ?? 'en'
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content' },
        { title: translate(locale, 'meta.title') },
        { name: 'description', content: translate(locale, 'meta.description') },
        // installable app: opens without the browser bar when added to the home screen (iOS and Android)
        { name: 'theme-color', content: '#0D0719' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'Gethereo' },
      ],
      // the colour of the first paint: no white flash before the stylesheet arrives (also the colour behind the iOS status bar)
      styles: [{ children: 'html,body{background:#0D0719}' }],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'icon', type: 'image/png', sizes: '48x48', href: '/icons/favicon-48.png' },
      ],
    }
  },
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: ErrorView,
})

function RootComponent() {
  const { locale, session } = Route.useRouteContext()
  return (
    <html lang={locale} data-theme="dark" style={{ backgroundColor: '#0D0719' }}>
      <head>
        <HeadContent />
      </head>
      <body>
        <LocaleProvider locale={locale}>
          <ToastProvider>
            <OfflineBanner />
            <SessionKeeper />
            <PointerGlow />
            <CommandPalette signedIn={Boolean(session.user)} />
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
