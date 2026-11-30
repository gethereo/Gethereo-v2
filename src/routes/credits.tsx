import { createFileRoute, redirect } from '@tanstack/react-router'
import { Link } from '@tanstack/react-router'
import { Header } from '~/components/app/Header'
import { PageSkeleton } from '~/components/app/Skeleton'
import { Card, CardContent, CardHeader } from '~/components/ui/card'
import { useLocale, useT } from '~/i18n/context'
import { translate, type MessageKey } from '~/i18n'
import { formatCredits, formatDate } from '~/lib/format'
import { getCredits } from '~/server/projects'

export const Route = createFileRoute('/credits')({
  beforeLoad: ({ context }) => {
    if (!context.session.user) throw redirect({ to: '/login' })
  },
  loader: () => getCredits(),
  pendingComponent: () => <PageSkeleton />,
  component: Credits,
})

function Credits() {
  const t = useT()
  const locale = useLocale()
  const { balance, entries } = Route.useLoaderData()

  function reasonLabel(reason: string): string {
    const key = `ledger.reason.${reason}` as MessageKey
    const label = translate(locale, key)
    return label ?? t('ledger.reason.unknown')
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn balance={balance} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
        <Link to="/projects" className="text-sm text-muted-foreground underline">
          {t('nav.projects')}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{t('credits.title')}</h1>
        <Card className="mt-6">
          <CardHeader>
            <p className="text-sm text-muted-foreground">{t('credits.balance')}</p>
            <p className="num text-4xl font-semibold">
              {balance} <span className="text-base font-normal text-muted-foreground">{t('credits.unit')}</span>
            </p>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">{t('credits.note')}</CardContent>
        </Card>
        <h2 className="mt-10 text-lg font-semibold">{t('credits.history')}</h2>
        {entries.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t('credits.empty')}</p>
        ) : (
          <ul className="mt-3 divide-y rounded-lg border bg-card">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{reasonLabel(e.reason)}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(e.created_at, locale)}</p>
                </div>
                <span
                  className={`num text-sm font-medium ${e.credits > 0 ? 'text-success' : e.credits < 0 ? 'text-foreground' : 'text-muted-foreground'}`}
                >
                  {formatCredits(e.credits)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
