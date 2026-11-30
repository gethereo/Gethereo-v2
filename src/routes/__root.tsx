import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import appCss from '~/styles.css?url'
import { LocaleProvider } from '~/i18n/context'
import { translate } from '~/i18n'
import { getLocale } from '~/server/locale'

export const Route = createRootRoute({
  beforeLoad: async () => ({ locale: await getLocale() }),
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
})

function RootComponent() {
  const { locale } = Route.useRouteContext()
  return (
    <html lang={locale}>
      <head>
        <HeadContent />
      </head>
      <body>
        <LocaleProvider locale={locale}>
          <Outlet />
        </LocaleProvider>
        <Scripts />
      </body>
    </html>
  )
}
