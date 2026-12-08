import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { SiteFan } from '~/components/app/LandingSections'
import { Button } from '~/components/ui/button'
import { Card, CardContent } from '~/components/ui/card'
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
  const [showPassword, setShowPassword] = useState(false)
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
      <main className="studio-glow mx-auto grid w-full max-w-5xl flex-1 items-center gap-14 px-4 pb-16 lg:grid-cols-[26rem_minmax(0,1fr)]">
        <div className="flex flex-col">
        <h1 className="text-center text-3xl font-bold tracking-tight">{t(signup ? 'login.title.signup' : 'login.title.signin')}</h1>
        <p className="mt-2 text-center text-muted-foreground">{t(signup ? 'login.subtitle.signup' : 'login.subtitle.signin')}</p>

        <Card className="mt-6 rounded-2xl border-white/10 bg-card/60 shadow-2xl backdrop-blur-xl">
          <CardContent className="p-5 pt-5">
            <div role="tablist" aria-label={t('login.tablist')} className="grid grid-cols-2 rounded-full border border-white/10 bg-secondary/60 p-1 text-sm font-medium">
              {(['signin', 'signup'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  onClick={() => {
                    setMode(id)
                    setError(null)
                  }}
                  className={`min-h-10 rounded-full transition-all duration-200 ${mode === id ? 'bg-primary text-primary-foreground shadow-[0_0_20px_-6px_var(--primary)]' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {t(id === 'signin' ? 'login.tab.signin' : 'login.tab.signup')}
                </button>
              ))}
            </div>

            {!session.configured && (
              <p role="status" className="mt-4 rounded-md bg-warning-subtle p-3 text-sm text-warning">
                {t('banner.notconfigured')}
              </p>
            )}

            <form onSubmit={(e) => void onSubmit(e)} className="mt-4 flex flex-col gap-3">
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
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby="password-hint"
                  className="pr-12"
                />
                <button
                  type="button"
                  aria-label={t(showPassword ? 'login.password.hide' : 'login.password.show')}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                </button>
              </div>
              <p id="password-hint" className="text-xs text-muted-foreground">
                {t('login.password.hint')}
              </p>
              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-subtle p-3 text-sm text-danger">
                  <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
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
            </form>
          </CardContent>
        </Card>
        <p className="mt-4 text-center text-xs text-muted-foreground">{t('login.trust')}</p>
        <Link to="/" className="mt-6 text-center text-sm text-muted-foreground underline">
          {t('login.back')}
        </Link>
        </div>
        <div className="hidden lg:block">
          <SiteFan />
        </div>
      </main>
    </div>
  )
}
