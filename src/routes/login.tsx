import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Input, Label } from '~/components/ui/input'
import { useT } from '~/i18n/context'

export const Route = createFileRoute('/login')({ component: Login })

function Login() {
  const t = useT()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    // Block 1: interface and redirect only. Real sign-in arrives in Block 2.
    void navigate({ to: '/projects' })
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header showLogin={false} />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-16">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{t('login.title')}</CardTitle>
            <CardDescription>{t('login.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="flex flex-col gap-3">
              <Label htmlFor="email">{t('login.email')}</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('login.email.placeholder')}
              />
              <Button type="submit" size="lg">
                {t('login.submit')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('login.notice')}</p>
            </form>
          </CardContent>
        </Card>
        <Link to="/" className="mt-6 text-center text-sm text-muted-foreground underline">
          {t('login.back')}
        </Link>
      </main>
    </div>
  )
}
