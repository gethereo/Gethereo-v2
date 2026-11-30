import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { ReceiptExample } from '~/components/app/ReceiptExample'
import { Label, Textarea } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import { saveDraft } from '~/lib/draft'

export const Route = createFileRoute('/')({ component: Landing })

function Landing() {
  const t = useT()
  const navigate = useNavigate()
  const { session } = Route.useRouteContext()
  const signedIn = Boolean(session.user)
  const [idea, setIdea] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    saveDraft(idea)
    void navigate({ to: signedIn ? '/projects' : '/login' })
  }

  const steps = [
    { n: 1, title: t('how.1.title'), body: t('how.1.body') },
    { n: 2, title: t('how.2.title'), body: t('how.2.body') },
    { n: 3, title: t('how.3.title'), body: t('how.3.body') },
  ]

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-8">
        <section className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            {t('hero.badge')}
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">{t('hero.title')}</h1>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">{t('hero.subtitle')}</p>
          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-3 text-left">
            <Label htmlFor="idea">{t('idea.label')}</Label>
            <Textarea
              id="idea"
              value={idea}
              maxLength={2000}
              onChange={(e) => setIdea(e.target.value)}
              placeholder={t('idea.placeholder')}
            />
            <Button type="submit" size="lg">
              {t('idea.submit')}
            </Button>
            <p className="text-center text-sm text-muted-foreground">{t('idea.cost')}</p>
          </form>
        </section>
        <section className="mt-16" aria-labelledby="how-title">
          <h2 id="how-title" className="text-center text-2xl font-bold tracking-tight">{t('how.title')}</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {steps.map((st) => (
              <li key={st.n}>
                <Card className="h-full">
                  <CardHeader>
                    <span className="num inline-flex size-7 items-center justify-center rounded-full bg-accent-subtle text-sm font-semibold text-primary">{st.n}</span>
                    <CardTitle className="mt-2">{st.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{st.body}</CardContent>
                </Card>
              </li>
            ))}
          </ol>
        </section>
        <section className="mt-16 grid items-center gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{t('example.title')}</h2>
            <p className="mt-3 text-muted-foreground">{t('example.body')}</p>
            <p className="mt-3 text-sm text-muted-foreground">{t('feature.cost.body')}</p>
          </div>
          <ReceiptExample />
        </section>
      </main>
      <footer className="px-4 py-6 text-center text-xs text-muted-foreground">{t('footer.note')}</footer>
    </div>
  )
}
