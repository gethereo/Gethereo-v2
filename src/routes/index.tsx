import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Bento } from '~/components/app/Bento'
import { MonitorExample } from '~/components/app/MonitorExample'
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

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-8">
        <section className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            {t('hero.badge')}
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            <span className="sr-only">{t('hero.title')}</span>
            <span aria-hidden>
              {t('hero.lead')} <span className="text-gradient-sapphire">{t('hero.emphasis')}</span>
            </span>
          </h1>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">{t('hero.subtitle')}</p>
          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-3 text-left">
            <Label htmlFor="idea">{t('idea.label')}</Label>
            <Textarea
              id="idea"
              value={idea}
              maxLength={2000}
              onChange={(e) => setIdea(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={placeholder}
            />
            <Button type="submit" size="lg">
              {t('idea.submit')}
            </Button>
            <p className="text-center text-sm text-muted-foreground">{t('idea.cost')}</p>
          </form>
        </section>
        <Bento />
        <section className="mt-16 grid items-center gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{t('example.title')}</h2>
            <p className="mt-3 text-muted-foreground">{t('example.body')}</p>
            <p className="mt-3 text-sm text-muted-foreground">{t('feature.cost.body')}</p>
          </div>
          <MonitorExample />
        </section>
      </main>
      <footer className="px-4 py-6 text-center text-xs text-muted-foreground">{t('footer.note')}</footer>
    </div>
  )
}
