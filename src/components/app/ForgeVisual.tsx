import { Check, Layers, Palette, PenTool, ShieldCheck, X } from 'lucide-react'
import { useT } from '~/i18n/context'
import type { PhaseId, PhaseView } from '~/lib/build-view'
import { cn } from '~/lib/utils'

const ICONS = { plan: Layers, design: Palette, write: PenTool, verify: ShieldCheck } as const

const SIZE = 176
const R = 68
const C = SIZE / 2

/**
 * The orbit: the build as a ring. The arc fills as stages finish, four nodes sit on the ring, the running one
 * pulses, a failed one turns red. The colours the architect chose pop out underneath.
 * It only draws what is really happening: every state comes from the real build steps.
 */
export function ForgeVisual({ phases, palette = [] }: { phases: PhaseView[]; palette?: string[] }) {
  const t = useT()
  const n = phases.length || 1
  const done = phases.filter((p) => p.state === 'passed').length
  const running = phases.some((p) => p.state === 'running')
  const pct = Math.min(100, Math.round(((done + (running ? 0.5 : 0)) / n) * 100))
  const current = phases.find((p) => p.state === 'running') ?? phases.find((p) => p.state === 'failed') ?? phases.filter((p) => p.state === 'passed').at(-1)
  const circ = 2 * Math.PI * R
  const failed = phases.some((p) => p.state === 'failed')
  return (
    <div className="mt-4 flex flex-col items-center">
      <div className="relative" style={{ width: SIZE, height: SIZE }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('forge.label')}>
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" aria-hidden>
          <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={6} />
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke={failed ? 'var(--danger)' : 'url(#orbit-grad)'}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - pct / 100)}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
          <defs>
            <linearGradient id="orbit-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--foil)" />
              <stop offset="55%" stopColor="var(--primary)" />
              <stop offset="100%" stopColor="var(--foil-violet)" />
            </linearGradient>
          </defs>
        </svg>
        {phases.map((p, i) => {
          const Icon = ICONS[p.id as PhaseId]
          const a = ((-90 + (i * 360) / n) * Math.PI) / 180
          const x = C + R * Math.cos(a)
          const y = C + R * Math.sin(a)
          return (
            <span
              key={p.id}
              title={t(`forge.${p.id}` as 'forge.plan')}
              className={cn(
                'absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border transition-all duration-500',
                p.state === 'pending' && 'border-white/15 bg-background text-muted-foreground/60',
                p.state === 'running' && 'border-primary bg-background text-primary shadow-[0_0_22px_-2px_var(--primary)] animate-pulse motion-reduce:animate-none',
                p.state === 'passed' && 'border-primary bg-primary text-primary-foreground',
                p.state === 'failed' && 'border-danger/70 bg-danger-subtle text-danger',
              )}
              style={{ left: x, top: y }}
            >
              {p.state === 'passed' ? <Check aria-hidden className="size-4" strokeWidth={3} /> : p.state === 'failed' ? <X aria-hidden className="size-4" /> : <Icon aria-hidden className="size-4" />}
            </span>
          )
        })}
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="num text-3xl font-semibold leading-none">{pct}<span className="text-base text-muted-foreground">%</span></p>
            {current && <p className="mt-1.5 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t(`forge.${current.id}` as 'forge.plan')}</p>}
          </div>
        </div>
      </div>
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
