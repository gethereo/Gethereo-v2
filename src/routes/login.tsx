import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Input, Label } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import type { MessageKey } from '~/i18n'
import { signIn, signUp, type AuthCode } from '~/server/auth'

export const Route = createFileRoute('/login')({
  beforeLoad: ({ context }) => {
    if (context.session.user) throw redirect({ to: '/projects' })
  },
  component: Login,
})

function Login() {
  const t = useT()
  const navigate = useNavigate()
  const router = useRouter()
  const { session } = Route.useRouteContext()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AuthCode | null>(null)
  const [confirmSent, setConfirmSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setConfirmSent(false)
    try {
      const res = await (mode === 'signin' ? signIn({ data: { email, password } }) : signUp({ data: { email, password } }))
      if (!res.ok) {
        setError(res.code)
      } else if (res.needsConfirmation) {
        setConfirmSent(true)
        setMode('signin')
      } else {
        await router.invalidate()
        await navigate({ to: '/projects' })
      }
    } catch {
      setError('unknown')
    } finally {
      setBusy(false)
    }
  }

  const signup = mode === 'signup'
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-16">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{t(signup ? 'login.title.signup' : 'login.title.signin')}</CardTitle>
            <CardDescription>{t(signup ? 'login.subtitle.signup' : 'login.subtitle.signin')}</CardDescription>
          </CardHeader>
          <CardContent>
            {!session.configured && (
              <p role="status" className="mb-4 rounded-md bg-warning-subtle p-3 text-sm text-warning">
                {t('banner.notconfigured')}
              </p>
            )}
            <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3">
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
              <Label htmlFor="password">{t('login.password')}</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete={signup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="password-hint"
              />
              <p id="password-hint" className="text-xs text-muted-foreground">
                {t('login.password.hint')}
              </p>
              {error && (
                <p role="alert" className="rounded-md bg-danger-subtle p-3 text-sm text-danger">
                  {t(`auth.error.${error}` as MessageKey)}
                </p>
              )}
              {confirmSent && (
                <p role="status" className="rounded-md bg-success-subtle p-3 text-sm text-success">
                  {t('auth.confirm.sent')}
                </p>
              )}
              <Button type="submit" size="lg" disabled={busy} aria-busy={busy}>
                {busy ? t('login.working') : t(signup ? 'login.submit.signup' : 'login.submit.signin')}
              </Button>
              <button
                type="button"
                className="text-sm text-muted-foreground underline"
                onClick={() => {
                  setMode(signup ? 'signin' : 'signup')
                  setError(null)
                }}
              >
                {t(signup ? 'login.switch.toSignin' : 'login.switch.toSignup')}
              </button>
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
