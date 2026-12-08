import { Link, createFileRoute } from '@tanstack/react-router'
import { Code2, Gift, Hammer, RotateCcw, ShieldCheck, Wrench } from 'lucide-react'
import { Header } from '~/components/app/Header'
import { SiteFooter } from '~/components/app/LandingSections'
import { Button } from '~/components/ui/button'
import { useT } from '~/i18n/context'
import { PRICES } from '~/lib/prices'

export const Route = createFileRoute('/pricing')({ component: Pricing })

function Pricing() {
  const t = useT()
  const { session } = Route.useRouteContext()
  const signedIn = Boolean(session.user)
  const plans = [
    { icon: Gift, title: t('pricing.start.title'), body: t('pricing.start.body'), credits: 10, hero: true },
    { icon: Hammer, title: t('pricing.build.title'), body: t('pricing.build.body'), credits: PRICES.create, hero: false },
    { icon: Wrench, title: t('pricing.change.title'), body: t('pricing.change.body'), credits: PRICES.edit, hero: false },
  ]
  const notes = [
    { icon: RotateCcw, title: t('pricing.refund.title'), body: t('pricing.refund.body') },
    { icon: Code2, title: t('pricing.code.title'), body: t('pricing.code.body') },
  ]
  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-8 pt-10 sm:pt-16">
        <p className="eyebrow text-center">{t('nav.pricing')}</p>
        <h1 className="text-gilded mt-4 text-center text-3xl leading-tight sm:text-5xl">{t('pricing.title')}</h1>
        <p className="mx-auto mt-4 max-w-xl text-center text-muted-foreground">{t('pricing.subtitle')}</p>
        <ul className="mt-12 grid gap-5 md:grid-cols-3">
          {plans.map(({ icon: Icon, title, body, credits, hero }) => (
            <li key={title} className={`glass ornate glass-hover flex flex-col rounded-3xl p-6 ${hero ? 'foil-live' : ''}`}>
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon aria-hidden className="size-5" /></span>
              <p className="text-gilded num mt-6 font-display text-6xl font-semibold leading-none">{credits}</p>
              <p className="eyebrow mt-2">{t('pricing.unit')}</p>
              <h2 className="mt-5 text-lg">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
        <ul className="mt-5 grid gap-5 md:grid-cols-2">
          {notes.map(({ icon: Icon, title, body }) => (
            <li key={title} className="glass ornate flex gap-4 rounded-2xl p-5">
              <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-foil/10 text-foil"><Icon aria-hidden className="size-4" /></span>
              <div>
                <h2 className="text-base">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-muted-foreground">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          {t('pricing.payments')}
        </p>
        <Button asChild size="lg" className="mt-8 w-full rounded-2xl sm:mx-auto sm:flex sm:w-72">
          <Link to={signedIn ? '/projects' : '/login'}>{t('pricing.cta')}</Link>
        </Button>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  )
}
