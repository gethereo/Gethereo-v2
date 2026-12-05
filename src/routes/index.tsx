import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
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
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-8 pt-8">
        <section className="studio-glow mx-auto max-w-2xl text-center">
          <span className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-medium text-muted-foreground"><span aria-hidden className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" />
            {t('hero.badge')}
          </span>
          <h1 className="text-titanium mt-4 text-4xl font-semibold tracking-tight sm:text-6xl sm:leading-[1.05]">{t('land.hero.title')}</h1>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground" aria-live="off">
            <span>{t('land.hero.lead')}</span>
            <span key={word} className="num inline-flex min-w-0 items-center rounded-md border border-white/10 bg-secondary/70 px-2.5 py-1 text-xs text-foreground animate-[gh-rise_300ms_ease-out_both] motion-reduce:animate-none">{word}</span>
          </p>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">{t('land.hero.sub')}</p>
          <form onSubmit={onSubmit} className="glass mt-9 flex flex-col gap-3 rounded-3xl p-3 text-left transition-shadow focus-within:border-primary/50 focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_0_60px_-16px_var(--primary)]">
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
          <p className="mt-3 text-center text-sm text-muted-foreground">{t('idea.cost')}</p>
        </section>
        <a
          href="/s/dis-klinigi-dentara"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('land.show.3.t')}
          className="glass group mx-auto mt-14 block max-w-4xl overflow-hidden rounded-t-2xl [mask-image:linear-gradient(to_bottom,black_60%,transparent)]"
        >
          <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="size-2.5 rounded-full bg-white/15" />
            <span className="num ml-3 truncate rounded-md bg-white/5 px-3 py-0.5 text-[11px] text-muted-foreground">beta.gethereo.com/s/dis-klinigi-dentara</span>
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
