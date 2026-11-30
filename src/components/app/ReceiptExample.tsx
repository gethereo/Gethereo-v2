import { useT } from '~/i18n/context'

/** A labelled, static illustration of a Build Receipt for the landing page. The numbers are samples, and it says so. */
export function ReceiptExample() {
  const t = useT()
  const lines: [string, string, string][] = [
    [t('build.step.plan'), t('build.step.passed'), 'text-success'],
    [t('build.step.write'), t('build.step.passed'), 'text-success'],
    [t('build.step.install'), `${t('build.step.passed')} · 41.2${t('build.seconds')}`, 'text-success'],
    [t('build.step.typecheck'), `${t('build.step.passed')} · 5.4${t('build.seconds')}`, 'text-success'],
    [t('build.step.build'), `${t('build.step.passed')} · 12.9${t('build.seconds')}`, 'text-success'],
    [t('build.step.smoke'), `${t('build.step.passed')} · 4.2${t('build.seconds')}`, 'text-success'],
  ]
  const money: [string, string, string][] = [
    [t('receipt.reserved'), '2', ''],
    [t('receipt.charged'), '2', ''],
    [t('receipt.refunded'), '0', ''],
    [t('receipt.repairs'), '1', 'text-warning'],
  ]
  return (
    <figure className="num mx-auto w-full max-w-sm rounded-lg border bg-surface-subtle p-4 text-sm" aria-label={`${t('example.badge')}: ${t('receipt.title')}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">{t('receipt.title')}</span>
        <span className="rounded-sm border px-1.5 py-0.5 font-sans text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{t('example.badge')}</span>
      </div>
      <dl className="mt-3 border-t border-dashed pt-3">
        {lines.map(([k, v, c]) => (
          <div key={k} className="flex justify-between py-0.5">
            <dt>{k}</dt>
            <dd className={c}>{v}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-3 border-t border-dashed pt-3">
        {money.map(([k, v, c]) => (
          <div key={k} className={`flex justify-between py-0.5 ${c}`}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 border-t border-dashed pt-3">
        <span className="rounded-sm border border-success px-2 py-0.5 text-xs font-semibold tracking-wide text-success">{t('receipt.stamp.succeeded')}</span>
      </div>
      <figcaption className="mt-3 font-sans text-xs text-muted-foreground">{t('example.note')}</figcaption>
    </figure>
  )
}
