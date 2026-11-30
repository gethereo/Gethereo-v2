import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { useT } from '~/i18n/context'
import { getAdminInfo, runSandboxCheck, type SandboxCheckResult } from '~/server/admin'

export const Route = createFileRoute('/admin/sandbox')({
  beforeLoad: ({ context }) => {
    if (!context.session.user) throw redirect({ to: '/login' })
  },
  loader: () => getAdminInfo(),
  component: AdminSandbox,
})

function AdminSandbox() {
  const t = useT()
  const info = Route.useLoaderData()
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<SandboxCheckResult | null>(null)

  async function run() {
    setRunning(true)
    setResult(null)
    try {
      setResult(await runSandboxCheck())
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
        <Link to="/projects" className="text-sm text-muted-foreground underline">
          {t('project.back')}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{t('admin.title')}</h1>
        {!info.isAdmin ? (
          <p role="alert" className="mt-4 rounded-md bg-warning-subtle p-3 text-sm text-warning">
            {t('admin.denied')}
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">{t('admin.subtitle')}</p>
            {!info.providerReady && (
              <p role="alert" className="mt-4 rounded-md bg-warning-subtle p-3 text-sm text-warning">
                {t('admin.notready')}
              </p>
            )}
            <Button className="mt-4 w-full" size="lg" disabled={running || !info.providerReady} aria-busy={running} onClick={() => void run()}>
              {running ? t('admin.running') : t('admin.run')}
            </Button>

            {result && (
              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>{t('admin.result')}</CardTitle>
                  <CardDescription>{result.ok ? 'OK' : `FAILED${result.error ? `: ${result.error}` : ''}`}</CardDescription>
                </CardHeader>
                <CardContent className="num flex flex-col gap-1 text-sm">
                  {result.steps.map((s, i) => (
                    <div key={i} className="flex justify-between gap-3">
                      <span className={s.ok ? 'text-success' : 'text-danger'}>
                        {s.ok ? '✓' : '✕'} {s.name}
                      </span>
                      <span className="text-muted-foreground">{s.note ? `${s.note} · ` : ''}{s.ms} ms</span>
                    </div>
                  ))}
                  <div className="mt-2 border-t border-dashed pt-2">
                    <div className="flex justify-between"><span>{t('admin.deleted')}</span><span>{result.deleted ? 'yes' : 'NO'}</span></div>
                    <div className="flex justify-between"><span>{t('admin.seconds')}</span><span>{result.sandboxSeconds}</span></div>
                    <div className="flex justify-between"><span>{t('admin.estimate')}</span><span>${result.estimatedUsd.toFixed(6)}</span></div>
                    <p className="mt-2 break-all text-xs text-muted-foreground">{t('admin.usage')}:</p>
                    <p className="break-all text-xs text-muted-foreground">{result.usageBefore ?? t('admin.usage.none')}</p>
                    <p className="break-all text-xs text-muted-foreground">{result.usageAfter ?? t('admin.usage.none')}</p>
                  </div>
                </CardContent>
              </Card>
            )}

            <h2 className="mt-8 text-lg font-semibold">{t('admin.recent')}</h2>
            {info.recent.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t('admin.recent.empty')}</p>
            ) : (
              <ul className="mt-2 divide-y rounded-lg border bg-card">
                {info.recent.map((b) => (
                  <li key={b.id} className="num flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <span>{b.id.slice(0, 8)} · {b.status}</span>
                    <span className="text-muted-foreground">{b.sandboxSeconds}s · ${b.estimatedUsd.toFixed(5)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  )
}
