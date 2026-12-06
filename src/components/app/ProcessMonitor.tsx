import { CheckCircle2, Circle, Loader2, Square, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ForgeVisual } from '~/components/app/ForgeVisual'
import { Badge, toneForStatus } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import type { MessageKey } from '~/i18n'
import { useT } from '~/i18n/context'
import { buildProgress, derivePhases, describeError, formatTokens, isFinalStatus, type BlueprintInfo, type FixView, type PhaseView, type StepState, type StepView } from '~/lib/build-view'
import type { BuildView } from '~/server/builds'

function StateIcon({ state, stopped = false, className = 'size-4' }: { state: StepState; stopped?: boolean; className?: string }) {
  if (state === 'running') return <Loader2 aria-hidden className={`${className} animate-spin text-primary motion-reduce:animate-none`} />
  if (state === 'passed') return <CheckCircle2 aria-hidden className={`${className} text-success`} />
  if (state === 'failed') return stopped ? <Square aria-hidden className={`${className} text-muted-foreground`} /> : <XCircle aria-hidden className={`${className} text-danger`} />
  return <Circle aria-hidden className={`${className} text-muted-foreground/60`} />
}

const TONE: Record<StepState, 'neutral' | 'accent' | 'success' | 'danger'> = { pending: 'neutral', running: 'accent', passed: 'success', failed: 'danger' }

/**
 * The live process monitor: what the engine is doing right now, a real progress bar made from the real
 * step states, a terminal with the build steps, and one honest line about cost. It replaces the old receipt box.
 */
/** Seconds since the build started, ticking every second while it runs (a plain clock, so the screen is never still). */
function useElapsed(startedAt: string, running: boolean): number {
  const start = Date.parse(startedAt)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running])
  return Number.isFinite(start) ? Math.max(0, Math.round((now - start) / 1000)) : 0
}

export function ProcessMonitor(props: {
  build: BuildView
  steps: StepView[]
  fixes: FixView[]
  detail?: string
  blueprint?: BlueprintInfo
  when: string
  stopping: boolean
  copied: boolean
  onStop: () => void
  onCopy: () => void
  onOpenPreview?: () => void
}) {
  const { build, steps, fixes, detail, blueprint, stopping, copied } = props
  const t = useT()
  const active = !isFinalStatus(build.status)
  const stopped = build.status === 'stopped'
  const phases = derivePhases(steps, build)
  const progress = buildProgress(steps, build.status)
  const tokens = build.tokensIn + build.tokensOut
  const err = describeError(build.errorCode)
  const failedEnd = build.status === 'failed' || build.status === 'timed_out'
  const terminalSteps = steps.filter((s) => s.id !== 'plan' && s.id !== 'write')
  const elapsed = useElapsed(build.startedAt, active)
  const current = phases.find((p) => p.state === 'running')
  const overall: StepState = active ? 'running' : build.status === 'succeeded' ? 'passed' : 'failed'

  return (
    <div className="studio-panel ornate w-full max-w-full overflow-x-hidden rounded-xl p-3" data-testid="process-monitor" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <StateIcon state={overall} stopped={stopped} className="size-5" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">{t('monitor.title')}</p>
            <p className="num text-[11px] leading-tight text-muted-foreground">
              {t(`build.status.${build.status}` as MessageKey)}
              {active ? ` · ${elapsed}${t('build.seconds')}` : ''}
              {tokens > 0 ? ` · ${formatTokens(tokens)} ${t('monitor.tokens')}` : ''}
            </p>
          </div>
        </div>
        <Badge tone={toneForStatus(build.status)} dot>
          {t(`build.status.${build.status}` as MessageKey)}
        </Badge>
      </div>

      <ForgeVisual phases={phases} palette={blueprint?.palette ?? []} />

      <div
        role="progressbar"
        aria-label={t('monitor.progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="mt-4 h-1 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary/60 via-primary to-foil transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>

      <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground" data-testid="current-phase">
        {active && <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />}
        <span className="min-w-0 truncate">{current ? t(`monitor.phase.${current.id}` as MessageKey) : t(`build.status.${build.status}` as MessageKey)}</span>
      </p>

      <details className="group mt-2" open={failedEnd}>
        <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground">{t('monitor.details')}</summary>
      <ol className="mt-3 flex flex-col gap-2.5">
        {phases.map((ph) => (
          <Phase key={ph.id} phase={ph} stopped={stopped} blueprint={ph.id === 'design' ? blueprint : undefined} />
        ))}
      </ol>

      {blueprint && (
        <div className="mt-3 rounded-lg border bg-background/40 px-3 py-2 text-xs" data-testid="blueprint">
          <p className="font-medium text-foreground">{t('monitor.blueprint')}: {blueprint.name}</p>
          <p className="mt-0.5 text-muted-foreground">
            {blueprint.mood ? `${blueprint.mood} · ` : ''}
            {blueprint.screens} {t(blueprint.screens === 1 ? 'monitor.screen.one' : 'monitor.screens')} · {blueprint.files} {t(blueprint.files === 1 ? 'monitor.file.one' : 'monitor.files')}
          </p>
          {blueprint.palette.length > 0 && (
            <ul className="mt-1.5 flex gap-1.5" aria-label={t('monitor.palette')}>
              {blueprint.palette.map((c) => (
                <li key={c} title={c} className="size-4 rounded-full border border-white/15" style={{ backgroundColor: c }} />
              ))}
            </ul>
          )}
        </div>
      )}

      <details className="group mt-3 rounded-lg border bg-background/40" open={active || failedEnd}>
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted-foreground">{t('monitor.terminal')}</summary>
        <div className="num space-y-0.5 border-t px-3 py-2 text-xs" role="log">
          {terminalSteps.map((s) => (
            <div key={s.id}>
              <div className="flex items-center justify-between gap-3">
                <span className={s.state === 'failed' ? 'text-danger' : s.state === 'passed' ? 'text-success' : s.state === 'running' ? 'text-primary' : 'text-muted-foreground'}>
                  {s.state === 'passed' ? '✓' : s.state === 'failed' ? '✕' : s.state === 'running' ? '›' : '·'} {t(`build.step.${s.id}` as MessageKey)}
                </span>
                <span className="text-muted-foreground">{s.durationMs !== undefined ? `${(s.durationMs / 1000).toFixed(1)}${t('build.seconds')}` : s.state === 'running' ? '…' : ''}</span>
              </div>
              {fixes.filter((f) => f.step === s.id).map((f) => (
                <div key={f.round} className="pl-4 text-warning">
                  ↻ {t('build.fix.round')} {f.round} · {t(f.state === 'running' ? 'build.fix.running' : 'build.fix.applied')}
                </div>
              ))}
              {s.state === 'failed' && s.log && (
                <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-background/60 p-2 text-[11px] text-muted-foreground">{s.log}</pre>
              )}
            </div>
          ))}
        </div>
      </details>

      </details>

      {build.errorCode && !stopped && (
        <div role="alert" className="mt-3 rounded-lg border border-danger/25 bg-danger-subtle p-3 text-xs text-danger">
          {t(`build.error.${err.key}` as MessageKey)}
          {err.step ? `: ${t(`build.step.${err.step}` as MessageKey)}` : ''}.
          {build.chargedCredits === 0 ? ` ${t('build.error.nocharge')}` : ''}
          {detail && (
            <details className="mt-2 text-muted-foreground">
              <summary className="cursor-pointer">{t('build.error.detail')}</summary>
              <pre className="num mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words text-[11px]">{detail}</pre>
            </details>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <p className="num text-xs text-muted-foreground">
          <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-primary align-middle" />
          {t('receipt.charged')} {build.chargedCredits}
          {build.refundedCredits > 0 ? <span className="text-success"> · ↩ {t('receipt.refunded')} {build.refundedCredits}</span> : ''}
          {!active && build.finishedAt ? ` · ${Math.max(0, Math.round((Date.parse(build.finishedAt) - Date.parse(build.startedAt)) / 1000))}${t('build.seconds')}` : ''}
          {fixes.length > 0 ? <span className="text-warning"> · {t('receipt.repairs')} {fixes.length}</span> : ''}
        </p>
        <div className="flex items-center gap-1">
          {active ? (
            <Button variant="outline" size="sm" disabled={stopping || build.stopRequested} onClick={props.onStop}>
              {stopping || build.stopRequested ? t('build.action.stopping') : t('build.action.stop')}
            </Button>
          ) : (
            <>
              {props.onOpenPreview && build.status === 'succeeded' && (
                <Button variant="outline" size="sm" className="lg:hidden" onClick={props.onOpenPreview}>
                  {t('build.openPreview')}
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={props.onCopy}>
                {copied ? t('receipt.copied') : t('receipt.copy')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Phase({ phase, stopped, blueprint }: { phase: PhaseView; stopped: boolean; blueprint?: BlueprintInfo }) {
  const t = useT()
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-2.5 text-sm">
        <StateIcon state={phase.state} stopped={stopped && phase.state === 'failed'} />
        <span className={`min-w-0 ${phase.state === 'pending' ? 'text-muted-foreground' : ''}`}>
          {t(`monitor.phase.${phase.id}` as MessageKey)}
          {blueprint && phase.state === 'passed' && <span className="block truncate text-[11px] text-muted-foreground">{blueprint.name} · {blueprint.screens} {t(blueprint.screens === 1 ? 'monitor.screen.one' : 'monitor.screens')} · {blueprint.files} {t(blueprint.files === 1 ? 'monitor.file.one' : 'monitor.files')}</span>}
        </span>
        {phase.state === 'running' && (
          <span aria-hidden className="flex h-4 items-end gap-0.5">
            {[0, 150, 300].map((d) => (
              <span key={d} className="w-1 animate-pulse rounded-full bg-primary motion-reduce:animate-none" style={{ height: `${60 + d / 6}%`, animationDelay: `${d}ms` }} />
            ))}
          </span>
        )}
      </span>
      <Badge tone={TONE[phase.state]} className="shrink-0">
        {t(`build.step.${phase.state}` as MessageKey)}
      </Badge>
    </li>
  )
}
