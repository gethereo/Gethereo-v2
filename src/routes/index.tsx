import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Seal } from '~/components/app/Seal'
import { AgentFlow, Ownership, PlatformStatus, Showcase, SiteFooter, useRotatingWord } from '~/components/app/LandingSections'
import { Label, Textarea } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import { useTypedPlaceholder } from '~/lib/use-typed-placeholder'
import { saveDraft } from '~/lib/draft'

export const Route = createFileRoute('/')({ component: Landing })

function Landing() {
  const t = useT()
  const navigate = useNavigate()
  const { session } = Route.useRouteContext()
  const signedIn = Boolean(session.user)
  const [idea, setIdea] = useState('')
  const [focused, setFocused] = useState(false)
  const placeholder = useTypedPlaceholder([t('hint.1'), t('hint.2'), t('hint.3')], !focused && idea === '')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    saveDraft(idea)
    void navigate({ to: signedIn ? '/projects' : '/login' })
  }

  const word = useRotatingWord([t('land.word.1'), t('land.word.2'), t('land.word.3'), t('land.word.4')])
  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-8 pt-10 sm:pt-16">
        <section className="grid items-center gap-10 lg:grid-cols-[1.12fr_0.88fr] lg:gap-16">
          <div>
            <p className="eyebrow flex items-center gap-3">
              <span aria-hidden className="h-px w-10 bg-gold/60" />
              {t('land.eyebrow')}
            </p>
            <h1 className="text-gilded mt-6 text-[2.7rem] leading-[1.02] sm:text-6xl lg:text-7xl">{t('land.hero.title')}</h1>
            <p className="mt-7 flex flex-wrap items-center gap-3 text-sm text-muted-foreground" aria-live="off">
              <span>{t('land.hero.lead')}</span>
              <span key={word} className="num inline-flex min-w-0 items-center border border-gold/40 bg-gold/10 px-3 py-1 text-xs tracking-wide text-gold animate-[gh-rise_300ms_ease-out_both] motion-reduce:animate-none">{word}</span>
            </p>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{t('land.hero.sub')}</p>
            <form onSubmit={onSubmit} className="glass ornate mt-9 flex max-w-xl flex-col gap-3 rounded-2xl p-3.5 text-left transition-shadow focus-within:border-gold/60 focus-within:shadow-[inset_0_1px_0_rgb(255_240_200/0.1),0_0_70px_-20px_var(--gold)]">
              <Label htmlFor="idea" className="sr-only">{t('idea.label')}</Label>
              <Textarea
                id="idea"
                value={idea}
                maxLength={2000}
                onChange={(e) => setIdea(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={placeholder}
                className="border-0 bg-transparent focus-visible:ring-0"
              />
              <Button type="submit" size="lg">
                {t('idea.submit')}
              </Button>
            </form>
            <p className="mt-3 max-w-xl text-sm text-muted-foreground">{t('idea.cost')}</p>
          </div>
          <div className="relative mx-auto w-full max-w-[19rem] sm:max-w-sm lg:max-w-none">
            <div aria-hidden className="absolute inset-[-18%] -z-10 bg-[radial-gradient(closest-side,oklch(0.82_0.12_85/0.2),transparent_70%)]" />
            <Seal label={t('land.seal')} className="w-full drop-shadow-[0_30px_60px_rgba(0,0,0,0.6)]" />
          </div>
        </section>
        <a
          href="/s/dis-klinigi-dentara"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('land.show.3.t')}
          className="glass ornate group mx-auto mt-16 block max-w-4xl overflow-hidden rounded-t-2xl [mask-image:linear-gradient(to_bottom,black_60%,transparent)]"
        >
          <div className="flex items-center gap-1.5 border-b border-gold/20 px-4 py-2.5" aria-hidden>
            <span className="size-2 rounded-full bg-gold/50" />
            <span className="size-2 rounded-full bg-gold/30" />
            <span className="size-2 rounded-full bg-gold/15" />
            <span className="num ml-3 truncate border border-gold/20 bg-gold/5 px-3 py-0.5 text-[11px] text-muted-foreground">beta.gethereo.com/s/dis-klinigi-dentara</span>
          </div>
          <img src="/showcase/dis-klinigi-dentara.jpg" alt="" width={1280} height={800} className="aspect-[8/4] w-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.015]" />
        </a>
        <AgentFlow />
        <Showcase />
        <Ownership />
        <PlatformStatus />
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  )
}
