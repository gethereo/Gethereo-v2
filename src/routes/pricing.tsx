import { Link, createFileRoute } from '@tanstack/react-router'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { useT } from '~/i18n/context'
import { PRICES } from '~/lib/prices'

export const Route = createFileRoute('/pricing')({ component: Pricing })

function Pricing() {
  const t = useT()
  const { session } = Route.useRouteContext()
  const items = [
    { title: t('pricing.start.title'), body: t('pricing.start.body'), credits: 10 },
    { title: t('pricing.build.title'), body: t('pricing.build.body'), credits: PRICES.create },
    { title: t('pricing.change.title'), body: t('pricing.change.body'), credits: PRICES.edit },
  ]
  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn={Boolean(session.user)} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
        <h1 className="text-3xl font-bold tracking-tight">{t('pricing.title')}</h1>
        <p className="mt-2 text-muted-foreground">{t('pricing.subtitle')}</p>
        <ul className="mt-6 flex flex-col gap-3">
          {items.map((i) => (
            <li key={i.title}>
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle as="h2">{i.title}</CardTitle>
                    <span className="num inline-flex items-center gap-1.5 font-medium">
                      <span aria-hidden className="size-2 rounded-full bg-primary" />
                      {i.credits} <span className="font-sans text-sm font-normal text-muted-foreground">{t('pricing.unit')}</span>
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">{i.body}</CardContent>
              </Card>
            </li>
          ))}
          {[
            { title: t('pricing.refund.title'), body: t('pricing.refund.body') },
            { title: t('pricing.code.title'), body: t('pricing.code.body') },
          ].map((i) => (
            <li key={i.title}>
              <Card>
                <CardHeader>
                  <CardTitle as="h2">{i.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">{i.body}</CardContent>
              </Card>
            </li>
          ))}
        </ul>
        <p className="mt-6 rounded-md bg-surface-subtle p-4 text-sm text-muted-foreground">{t('pricing.payments')}</p>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link to={session.user ? '/projects' : '/login'}>{t('pricing.cta')}</Link>
        </Button>
      </main>
    </div>
  )
}
