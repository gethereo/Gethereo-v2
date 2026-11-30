import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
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

  const features = [
    { title: t('feature.tested.title'), body: t('feature.tested.body') },
    { title: t('feature.code.title'), body: t('feature.code.body') },
    { title: t('feature.cost.title'), body: t('feature.cost.body') },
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
        <section className="mt-14 grid gap-4 sm:grid-cols-3">
          {features.map((f) => (
            <Card key={f.title}>
              <CardHeader>
                <CardTitle>{f.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{f.body}</CardContent>
            </Card>
          ))}
        </section>
      </main>
      <footer className="px-4 py-6 text-center text-xs text-muted-foreground">{t('footer.note')}</footer>
    </div>
  )
}
