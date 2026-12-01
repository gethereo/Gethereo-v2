import { Link } from '@tanstack/react-router'
import { Briefcase, Building2, Car, Copy, ExternalLink, GraduationCap, HeartPulse, LineChart, Pencil, Plane, Dumbbell, Eye, Palette, ShoppingBag, AppWindow, ChevronRight, Trash2, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import { Badge } from '~/components/ui/badge'
import { Menu } from '~/components/ui/menu'
import { useLocale, useT } from '~/i18n/context'
import type { MessageKey } from '~/i18n'
import { relativeTime } from '~/lib/format'
import { sectorOf, type SectorKey } from '~/lib/project'
import { sitePath } from '~/lib/slug'
import type { ProjectRow } from '~/server/projects'

const ICONS: Record<SectorKey, LucideIcon> = {
  realestate: Building2, health: HeartPulse, fintech: LineChart, saas: Briefcase, food: UtensilsCrossed, education: GraduationCap,
  travel: Plane, fitness: Dumbbell, commerce: ShoppingBag, auto: Car, creative: Palette, other: AppWindow,
}

/**
 * A project on the dashboard: sector, a short summary, the live address or the draft state, last update.
 * Titanium surface with a sapphire edge on hover. Preview and Edit appear on hover (always visible on phones).
 */
export function ProjectCard({ project: p, onRename, onDuplicate, onDelete }: { project: ProjectRow; onRename: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const t = useT()
  const locale = useLocale()
  const sector = sectorOf(`${p.name} ${p.idea}`)
  const Icon = ICONS[sector]
  const built = Boolean(p.current_version_id)
  const host = typeof window === 'undefined' ? 'beta.gethereo.com' : window.location.host
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-card/70 transition-all duration-200 hover:border-primary/40 hover:shadow-[0_0_32px_-12px_var(--primary)] focus-within:border-primary/50">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 bg-gradient-to-br from-primary/10 via-transparent to-transparent px-4 py-3">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-primary">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary/10"><Icon aria-hidden className="size-4" /></span>
          {t(`sector.${sector}` as MessageKey)}
        </span>
        <Menu
          className="relative z-10 -mr-2"
          label={`${t('projects.actions')}: ${p.name}`}
          items={[
            { label: t('projects.rename'), icon: <Pencil aria-hidden className="size-4" />, onSelect: onRename },
            { label: t('projects.duplicate'), icon: <Copy aria-hidden className="size-4" />, onSelect: onDuplicate },
            { label: t('projects.delete'), icon: <Trash2 aria-hidden className="size-4" />, danger: true, onSelect: onDelete },
          ]}
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className="min-w-0 break-words text-base font-semibold leading-snug">
          <Link to="/projects/$id" params={{ id: p.id }} aria-label={`${t('projects.open')}: ${p.name}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {p.name}
          </Link>
        </h3>
        <p className="line-clamp-2 break-words text-sm text-muted-foreground">{p.idea}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {p.live_slug ? (
            <a href={sitePath(p.live_slug)} target="_blank" rel="noopener noreferrer" className="relative z-10 inline-flex min-w-0 items-center gap-1.5 rounded-full border border-success/30 bg-success-subtle px-2.5 py-1 text-success">
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />
              <span className="truncate">{t('card.live')} · {host}{sitePath(p.live_slug)}</span>
            </a>
          ) : (
            <Badge tone={built ? 'accent' : 'neutral'}>{t(built ? 'projects.status.built' : 'projects.status.draft')}</Badge>
          )}
          <span className="ml-auto whitespace-nowrap">{t('projects.updated')} {relativeTime(p.updated_at, locale)}</span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>
        <div className="relative z-10 hidden gap-2 transition-opacity sm:flex sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {built && p.current_version_id && (
            <a href={`/preview/${p.current_version_id}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-secondary text-xs font-medium hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Eye aria-hidden className="size-3.5" />
              {t('card.preview')}
              <ExternalLink aria-hidden className="size-3 opacity-60" />
            </a>
          )}
          <Link to="/projects/$id" params={{ id: p.id }} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 border-t-white/25 bg-btn text-xs font-medium text-white hover:bg-btn-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Pencil aria-hidden className="size-3.5" />
            {t('card.edit')}
          </Link>
        </div>
      </div>
    </article>
  )
}
