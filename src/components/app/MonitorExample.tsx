import { CheckCircle2 } from 'lucide-react'
import { Badge } from '~/components/ui/badge'
import { useT } from '~/i18n/context'

/** A labelled, static illustration of the live process monitor for the landing page. The numbers are samples, and it says so. */
export function MonitorExample() {
  const t = useT()
  const phases = [t('monitor.phase.plan'), t('monitor.phase.write'), t('monitor.phase.verify')]
  const lines: [string, string][] = [
    [t('build.step.install'), `41.2${t('build.seconds')}`],
    [t('build.step.typecheck'), `5.4${t('build.seconds')}`],
    [t('build.step.build'), `12.9${t('build.seconds')}`],
    [t('build.step.smoke'), `4.2${t('build.seconds')}`],
  ]
  return (
    <figure className="studio-panel mx-auto w-full max-w-sm rounded-xl p-4 text-sm" aria-label={`${t('example.badge')}: ${t('monitor.title')}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 aria-hidden className="size-5 text-success" />
          <div>
            <p className="text-sm font-semibold leading-tight">{t('monitor.title')}</p>
            <p className="num text-[11px] leading-tight text-muted-foreground">12.4k {t('monitor.tokens')}</p>
          </div>
        </div>
        <Badge tone="neutral">{t('example.badge')}</Badge>
      </div>
      <div aria-hidden className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full w-full rounded-full bg-gradient-to-r from-primary/50 to-primary" />
      </div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {phases.map((p) => (
          <li key={p} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <CheckCircle2 aria-hidden className="size-4 shrink-0 text-success" />
              <span className="min-w-0">{p}</span>
            </span>
            <Badge tone="success" className="shrink-0">{t('build.step.passed')}</Badge>
          </li>
        ))}
      </ul>
      <div className="num mt-3 space-y-0.5 rounded-lg border bg-background/40 px-3 py-2 text-xs">
        {lines.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <span className="text-success">✓ {k}</span>
            <span className="text-muted-foreground">{v}</span>
          </div>
        ))}
        <div className="text-warning">↻ {t('build.fix.round')} 1 · {t('build.fix.applied')}</div>
      </div>
      <p className="num mt-3 border-t pt-3 text-xs text-muted-foreground">
        <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-primary align-middle" />
        {t('receipt.charged')} 2 · {t('receipt.refunded')} 0 · 142{t('build.seconds')}
      </p>
      <figcaption className="mt-2 font-sans text-xs text-muted-foreground">{t('example.note')}</figcaption>
    </figure>
  )
}
