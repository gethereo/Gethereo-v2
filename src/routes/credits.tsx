import { createFileRoute, redirect } from '@tanstack/react-router'
import { Link } from '@tanstack/react-router'
import { Header } from '~/components/app/Header'
import { PageSkeleton } from '~/components/app/Skeleton'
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
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16 pt-8">
        <Link to="/projects" className="eyebrow hover:text-foreground">{t('nav.projects')}</Link>
        <h1 className="text-titanium mt-3 text-3xl sm:text-4xl">{t('credits.title')}</h1>
        <section className="glass ornate foil-live mt-8 rounded-3xl p-6 sm:p-8" aria-label={t('credits.balance')}>
          <p className="eyebrow">{t('credits.balance')}</p>
          <p className="text-gilded num mt-3 font-display text-7xl font-semibold leading-none sm:text-8xl">{balance}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t('credits.unit')}</p>
          <p className="mt-6 max-w-md text-sm leading-relaxed text-muted-foreground">{t('credits.note')}</p>
        </section>
        <h2 className="mt-12 text-xl">{t('credits.history')}</h2>
        {entries.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t('credits.empty')}</p>
        ) : (
          <ol className="relative mt-5 flex flex-col gap-2 border-l border-white/10 pl-6">
            {entries.map((e) => {
              const tone = e.entry_type === 'refund' || e.entry_type === 'grant' ? 'bg-success' : e.entry_type === 'reserve' ? 'bg-warning' : 'bg-foil'
              return (
                <li key={e.id} className="glass relative flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                  <span aria-hidden className={`absolute -left-[1.85rem] top-1/2 size-2.5 -translate-y-1/2 rounded-full ring-4 ring-background ${tone}`} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{reasonLabel(e.reason)}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(e.created_at, locale)}</p>
                  </div>
                  <span className={`num rounded-full px-2.5 py-0.5 text-sm font-medium ${e.credits > 0 ? 'bg-success-subtle text-success' : e.credits < 0 ? 'bg-white/5 text-foreground' : 'text-muted-foreground'}`}>
                    {formatCredits(e.credits)}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </main>
    </div>
  )
}
