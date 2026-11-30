import { useRouter } from '@tanstack/react-router'
import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import type { MessageKey } from '~/i18n'
import { useLocale, useT } from '~/i18n/context'
import { deriveSteps, describeError, isFinalStatus, lastDetail, receiptText, type StepView } from '~/lib/build-view'
import { formatDate } from '~/lib/format'
import { advanceProjectBuild, getBuildLive, startBuild, stopBuild, type BuildView, type EventView } from '~/server/builds'

type Props = {
  projectId: string
  initial: { builds: BuildView[]; events: EventView[]; balance: number; cost: number; canBuild: boolean }
}

export function BuildPanel({ projectId, initial }: Props) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [build, setBuild] = useState<BuildView | undefined>(initial.builds[0])
  const [events, setEvents] = useState<EventView[]>(initial.events)
  const [balance, setBalance] = useState(initial.balance)
  const [starting, setStarting] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const active = build ? !isFinalStatus(build.status) : false
  const buildId = build?.id
  const status = build?.status

  // While a build runs, push it forward and refresh the timeline. Safe to close the page: the watchdog continues it.
  useEffect(() => {
    if (!buildId || !active) return
    let cancelled = false
    let busy = false
    const tick = async () => {
      if (busy || cancelled) return
      busy = true
      try {
        await advanceProjectBuild({ data: { id: buildId } })
        const live = await getBuildLive({ data: { id: buildId } })
        if (live && !cancelled) {
          setBuild(live.build)
          setEvents(live.events)
          setBalance(live.balance)
          if (isFinalStatus(live.build.status)) {
            setStopping(false)
            void router.invalidate()
          }
        }
      } catch {
        /* the next tick retries */
      } finally {
        busy = false
      }
    }
    void tick()
    const h = setInterval(() => void tick(), 2500)
    return () => {
      cancelled = true
      clearInterval(h)
    }
  }, [buildId, active, status, router])

  async function onStart() {
    setStarting(true)
    setMessage(null)
    try {
      const res = await startBuild({ data: { projectId } })
      if (!res.ok) {
        const base = t(`build.start.error.${res.code}` as MessageKey)
        setMessage(res.code === 'rate_limited' && res.retryAfterSeconds ? `${base} ${res.retryAfterSeconds} ${t('build.seconds')}` : base)
        return
      }
      const live = await getBuildLive({ data: { id: res.buildId } })
      if (live) {
        setBuild(live.build)
        setEvents(live.events)
        setBalance(live.balance)
      }
    } catch {
      setMessage(t('build.start.error.unknown'))
    } finally {
      setStarting(false)
    }
  }

  async function onStop() {
    if (!buildId) return
    setStopping(true)
    try {
      await stopBuild({ data: { id: buildId } })
    } catch {
      setStopping(false)
    }
  }

  const steps = build ? deriveSteps(build, events) : []
  const notEnough = balance < initial.cost

  return (
    <Card className="mt-6">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>{t('build.title')}</CardTitle>
          <span className="rounded-sm bg-accent-subtle px-2 py-0.5 text-xs font-medium text-primary">{t('build.badge.test')}</span>
        </div>
        <CardDescription>{t('build.subtitle')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!initial.canBuild ? (
          <div role="status" className="rounded-md bg-surface-subtle p-4">
            <p className="font-medium">{t('build.soon.title')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('build.soon.body')}</p>
          </div>
        ) : (
          !active && (
            <div className="flex flex-col gap-3">
              <div className="rounded-md bg-surface-subtle p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">{t('build.cost.label')}</span>
                  <span className="num inline-flex items-center gap-1.5 font-medium">
                    <span aria-hidden className="size-2 rounded-full bg-primary" />
                    {initial.cost} <span className="font-sans text-sm font-normal text-muted-foreground">{t('build.unit')}</span>
                  </span>
                </div>
                <p className="num mt-1 text-xs text-muted-foreground">
                  {t('build.cost.after')}: {Math.max(0, balance - initial.cost)}
                </p>
              </div>
              {notEnough && (
                <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning">
                  {t('build.lowcredits')}
                </p>
              )}
              {message && (
                <p role="alert" className="rounded-md bg-danger-subtle p-3 text-sm text-danger">
                  {message}
                </p>
              )}
              <Button size="lg" disabled={starting || notEnough} aria-busy={starting} onClick={() => void onStart()}>
                {starting ? (
                  t('build.action.starting')
                ) : (
                  <>
                    {t('build.action.start')} · <span className="num">{initial.cost}</span> {t('build.unit')}
                  </>
                )}
              </Button>
              <p className="text-xs text-muted-foreground">{t('build.cost.refund')}</p>
            </div>
          )
        )}

        {build && (
          <div aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">{t('build.timeline')}</h3>
              <span className="text-xs text-muted-foreground">{t(`build.status.${build.status}` as MessageKey)}</span>
            </div>
            <ol className="mt-2 divide-y rounded-md border bg-card">
              {steps.map((s) => (
                <StepRow key={s.id} step={s} />
              ))}
            </ol>
            {active && (
              <Button variant="outline" className="mt-3 w-full" disabled={stopping || build.stopRequested} onClick={() => void onStop()}>
                {stopping || build.stopRequested ? t('build.action.stopping') : t('build.action.stop')}
              </Button>
            )}
          </div>
        )}

        {build && !active && (
          <Receipt
            build={build}
            steps={steps}
            detail={lastDetail(events)}
            when={formatDate(build.startedAt, locale)}
            onCopy={async () => {
              try {
                await navigator.clipboard.writeText(
                  receiptText({
                    id: build.id, status: build.status, estimated: build.estimatedCredits, reserved: build.reservedCredits,
                    charged: build.chargedCredits, refunded: build.refundedCredits, sandboxSeconds: build.sandboxSeconds, steps,
                    errorCode: build.errorCode, detail: lastDetail(events),
                  }),
                )
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              } catch {
                /* clipboard can be blocked */
              }
            }}
            copied={copied}
          />
        )}
      </CardContent>
    </Card>
  )
}

function StepRow({ step }: { step: StepView }) {
  const t = useT()
  const label = t(`build.step.${step.id}` as MessageKey)
  const icon =
    step.state === 'passed' ? <CheckCircle2 aria-hidden className="size-4 text-success" /> :
    step.state === 'failed' ? <XCircle aria-hidden className="size-4 text-danger" /> :
    step.state === 'running' ? <Loader2 aria-hidden className="size-4 animate-spin text-primary motion-reduce:animate-none" /> :
    <Circle aria-hidden className="size-4 text-muted-foreground" />
  return (
    <li className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm">
          {icon}
          {label}
        </span>
        <span className="num text-xs text-muted-foreground">
          {step.durationMs !== undefined ? `${(step.durationMs / 1000).toFixed(1)} ${t('build.seconds')}` : t(`build.step.${step.state}` as MessageKey)}
        </span>
      </div>
      {step.state === 'failed' && step.log && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-muted-foreground">{t('build.log')}</summary>
          <pre className="num mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-surface-subtle p-2 text-xs">{step.log}</pre>
        </details>
      )}
    </li>
  )
}

function Receipt({ build, steps, detail, when, onCopy, copied }: { build: BuildView; steps: StepView[]; detail?: string; when: string; onCopy: () => void; copied: boolean }) {
  const t = useT()
  const err = describeError(build.errorCode)
  const tone = build.status === 'succeeded' ? 'text-success border-success' : build.status === 'stopped' ? 'text-muted-foreground border-border' : 'text-danger border-danger'
  const lines: [MessageKey, number][] = [
    ['receipt.estimated', build.estimatedCredits], ['receipt.reserved', build.reservedCredits],
    ['receipt.charged', build.chargedCredits], ['receipt.refunded', build.refundedCredits],
  ]
  return (
    <section aria-label={t('receipt.title')} className="num rounded-lg border bg-card p-4 text-sm" style={{ background: 'var(--surface-subtle)' }}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">{t('receipt.title')} · {build.id.slice(0, 8)}</span>
        <span className="text-xs text-muted-foreground">{when}</span>
      </div>
      <dl className="mt-3 border-t border-dashed pt-3">
        {steps.map((s) => (
          <div key={s.id} className="flex justify-between py-0.5">
            <dt>{t(`build.step.${s.id}` as MessageKey)}</dt>
            <dd className={s.state === 'failed' ? 'text-danger' : s.state === 'passed' ? 'text-success' : 'text-muted-foreground'}>
              {t(`build.step.${s.state}` as MessageKey)}{s.durationMs !== undefined ? ` · ${(s.durationMs / 1000).toFixed(1)}${t('build.seconds')}` : ''}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="mt-3 border-t border-dashed pt-3">
        {lines.map(([k, v]) => (
          <div key={k} className={`flex justify-between py-0.5 ${k === 'receipt.refunded' && v > 0 ? 'text-success' : ''}`}>
            <dt>{t(k)}</dt>
            <dd>{k === 'receipt.refunded' && v > 0 ? '↩ ' : ''}{v}</dd>
          </div>
        ))}
        <div className="flex justify-between py-0.5 text-muted-foreground">
          <dt>{t('receipt.sandbox')}</dt>
          <dd>{build.sandboxSeconds} {t('build.seconds')}</dd>
        </div>
      </dl>
      {build.errorCode && (
        <div className="mt-3 border-t border-dashed pt-3 font-sans text-sm">
          <p role="alert" className="text-danger">
            {t(`build.error.${err.key}` as MessageKey)}{err.step ? `: ${t(`build.step.${err.step}` as MessageKey)}` : ''}.
            {build.chargedCredits === 0 ? ` ${t('build.error.nocharge')}` : ''}
          </p>
          {detail && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">{t('build.error.detail')}</summary>
              <pre className="num mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-card p-2 text-xs">{detail}</pre>
            </details>
          )}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed pt-3">
        <span className={`rounded-sm border px-2 py-0.5 text-xs font-semibold tracking-wide ${tone}`}>
          {t(`receipt.stamp.${build.status}` as MessageKey)}
        </span>
        <Button variant="ghost" size="sm" onClick={onCopy}>
          {copied ? t('receipt.copied') : t('receipt.copy')}
        </Button>
      </div>
    </section>
  )
}
