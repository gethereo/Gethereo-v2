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
          <span className="inline-block rounded-full border border-white/10 bg-card/60 px-3 py-1 text-xs font-medium text-muted-foreground">
            {t('hero.badge')}
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            <span className="sr-only">{t('hero.title')}</span>
            <span aria-hidden>
              {t('land.hero.lead')} <span className="text-gradient-sapphire">{word}</span>
              <span className="ml-0.5 inline-block h-[0.9em] w-0.5 translate-y-1 animate-pulse bg-primary motion-reduce:animate-none" />
            </span>
          </h1>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">{t('land.hero.sub')}</p>
          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-3 rounded-2xl border border-white/10 bg-card/50 p-3 text-left shadow-2xl backdrop-blur-md focus-within:border-primary/50 focus-within:shadow-[0_0_40px_-12px_var(--primary)]">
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
        <AgentFlow />
        <Showcase />
        <Ownership />
        <PlatformStatus />
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  )
}
