import { Check, Layers, Palette, PenTool, ShieldCheck, X } from 'lucide-react'
import { Fragment } from 'react'
import { useT } from '~/i18n/context'
import type { PhaseId, PhaseView } from '~/lib/build-view'
import { cn } from '~/lib/utils'

const ICONS = { plan: Layers, design: Palette, write: PenTool, verify: ShieldCheck } as const

/**
 * The forge: the build as a living circuit. Each stage is a node, the links between them carry light while the next
 * stage works, finished stages are lit, a failed one turns red. The colours the architect chose pop out underneath.
 * It only draws what is really happening: every state comes from the real build steps.
 */
export function ForgeVisual({ phases, palette = [] }: { phases: PhaseView[]; palette?: string[] }) {
  const t = useT()
  return (
    <div className="mt-4">
      <ol className="flex items-start" aria-label={t('forge.label')}>
        {phases.map((p, i) => {
          const Icon = ICONS[p.id as PhaseId]
          const next = phases[i + 1]
          return (
            <Fragment key={p.id}>
              <li className="flex w-[4.2rem] shrink-0 flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'relative grid size-11 place-items-center rounded-2xl border transition-all duration-500',
                    p.state === 'pending' && 'border-white/10 bg-white/[0.03] text-muted-foreground/60',
                    p.state === 'running' && 'border-primary/70 bg-primary/10 text-primary shadow-[0_0_26px_-4px_var(--primary)]',
                    p.state === 'passed' && 'border-primary bg-primary text-primary-foreground shadow-[0_0_22px_-6px_var(--primary)]',
                    p.state === 'failed' && 'border-danger/60 bg-danger-subtle text-danger',
                  )}
                >
                  {p.state === 'running' && <span aria-hidden className="absolute inset-0 animate-ping rounded-2xl bg-primary/25 motion-reduce:animate-none" />}
                  {p.state === 'passed' ? <Check aria-hidden className="size-5" strokeWidth={3} /> : p.state === 'failed' ? <X aria-hidden className="size-5" /> : <Icon aria-hidden className="size-5" />}
                </span>
                <span className={cn('text-[10px] uppercase tracking-[0.16em]', p.state === 'pending' ? 'text-muted-foreground/60' : 'text-foreground')}>{t(`forge.${p.id}` as 'forge.plan')}</span>
              </li>
              {next && (
                <span
                  aria-hidden
                  className={cn(
                    'mt-[1.35rem] h-0.5 min-w-3 flex-1 rounded-full',
                    p.state === 'passed' && next.state === 'running' ? 'forge-flow' : p.state === 'passed' ? 'bg-primary' : 'bg-white/10',
                  )}
                />
              )}
            </Fragment>
          )
        })}
      </ol>
      {palette.length > 0 && (
        <ul className="mt-3 flex items-center gap-2" aria-label={t('monitor.palette')}>
          {palette.map((c, i) => (
            <li key={c} title={c} className="size-5 rounded-full border border-white/20 shadow-[0_0_14px_-2px_var(--c)] animate-[gh-pop_420ms_cubic-bezier(0.2,1.6,0.4,1)_both]" style={{ backgroundColor: c, animationDelay: `${i * 90}ms`, ['--c' as string]: c }} />
          ))}
        </ul>
      )}
    </div>
  )
}
