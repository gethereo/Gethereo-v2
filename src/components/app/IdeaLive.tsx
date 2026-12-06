import { useT } from '~/i18n/context'
import type { MessageKey } from '~/i18n'
import { sectorOf, type SectorKey } from '~/lib/project'

type Layout = 'showcase' | 'dashboard' | 'list' | 'gallery'
/** A first guess at the look of a field: its paper, its ink and its two accents. Only a sketch while the person types. */
export const THEMES: Record<SectorKey, { bg: string; ink: string; a: string; b: string; layout: Layout }> = {
  realestate: { bg: '#F6F1E8', ink: '#1B2A30', a: '#0E5E6F', b: '#C9A24D', layout: 'showcase' },
  health: { bg: '#F2FAF8', ink: '#0F3D3A', a: '#12A594', b: '#7FD6C8', layout: 'showcase' },
  fintech: { bg: '#0E0B1F', ink: '#E8E4FF', a: '#7C5CFF', b: '#3BF0A6', layout: 'dashboard' },
  saas: { bg: '#0B1020', ink: '#DDE6FF', a: '#4F8CFF', b: '#8E9BC7', layout: 'dashboard' },
  food: { bg: '#FBF3E8', ink: '#3A2418', a: '#C2552B', b: '#E8B04B', layout: 'list' },
  education: { bg: '#FFFFFF', ink: '#1E2A78', a: '#2F44D6', b: '#FFC83D', layout: 'list' },
  travel: { bg: '#FFF4EA', ink: '#3A2A22', a: '#F26A2E', b: '#F5A3B8', layout: 'gallery' },
  fitness: { bg: '#0B0B0B', ink: '#F2F2F2', a: '#FF5A1F', b: '#8E8E8E', layout: 'showcase' },
  commerce: { bg: '#FFFFFF', ink: '#111111', a: '#111111', b: '#C9F23F', layout: 'gallery' },
  auto: { bg: '#0B0C10', ink: '#E8E8E8', a: '#D4AF37', b: '#7C7C86', layout: 'gallery' },
  creative: { bg: '#F5EFE6', ink: '#222222', a: '#E4572E', b: '#2B6CB0', layout: 'gallery' },
  other: { bg: '#10131F', ink: '#E7EAF6', a: '#7C5CFF', b: '#3BF0A6', layout: 'showcase' },
}

const bar = 'block rounded-[3px] transition-colors duration-700'

function Showcase() {
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center gap-2"><i className={`${bar} size-4 bg-[var(--a)]`} /><i className={`${bar} ml-auto h-1.5 w-8 bg-[var(--ink)] opacity-40`} /><i className={`${bar} h-1.5 w-8 bg-[var(--ink)] opacity-40`} /><i className={`${bar} h-1.5 w-8 bg-[var(--ink)] opacity-40`} /></div>
      <div className="grid flex-1 grid-cols-[1.1fr_1fr] gap-3">
        <div className="flex flex-col justify-center gap-2">
          <i className={`${bar} h-3 w-[88%] bg-[var(--ink)]`} />
          <i className={`${bar} h-3 w-[64%] bg-[var(--ink)]`} />
          <i className={`${bar} mt-1 h-1.5 w-[90%] bg-[var(--ink)] opacity-40`} />
          <i className={`${bar} h-1.5 w-[70%] bg-[var(--ink)] opacity-40`} />
          <i className={`${bar} mt-2 h-5 w-20 rounded-md bg-[var(--a)]`} />
        </div>
        <i className={`${bar} rounded-lg`} style={{ backgroundImage: 'linear-gradient(135deg, var(--a), var(--b))' }} />
      </div>
      <div className="grid grid-cols-3 gap-2">{[0, 1, 2].map((k) => <i key={k} className={`${bar} h-9 rounded-md border-t-2 border-[var(--b)] bg-[var(--ink)] opacity-[0.12]`} />)}</div>
    </div>
  )
}

function Dashboard() {
  const heights = [38, 62, 45, 80, 58, 92, 70]
  return (
    <div className="grid h-full grid-cols-[2.2rem_1fr] gap-3">
      <div className="flex flex-col gap-2 rounded-md bg-[var(--ink)] p-1.5 opacity-[0.14]">{[0, 1, 2, 3].map((k) => <i key={k} className="block h-2 rounded-sm bg-[var(--ink)]" />)}</div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">{['a', 'b', 'a'].map((c, k) => <i key={k} className={`${bar} h-8 rounded-md`} style={{ background: `var(--${c})`, opacity: k === 1 ? 0.85 : 1 }} />)}</div>
        <div className="flex flex-1 items-end gap-1.5 rounded-md border border-[var(--ink)]/10 p-2">
          {heights.map((h, k) => <i key={k} className="block flex-1 origin-bottom animate-[gh-grow_700ms_ease-out_both] rounded-t-[3px] bg-[var(--a)]" style={{ height: `${h}%`, animationDelay: `${k * 70}ms` }} />)}
        </div>
        <div className="flex flex-col gap-1.5">{[0, 1].map((k) => <i key={k} className={`${bar} h-1.5 bg-[var(--ink)] opacity-30`} style={{ width: `${90 - k * 22}%` }} />)}</div>
      </div>
    </div>
  )
}

function List() {
  return (
    <div className="flex h-full flex-col gap-2.5">
      <i className={`${bar} h-3 w-1/2 bg-[var(--ink)]`} />
      <div className="flex gap-1.5">{[0, 1, 2, 3].map((k) => <i key={k} className={`${bar} h-4 w-12 rounded-full ${k === 0 ? 'bg-[var(--a)]' : 'bg-[var(--ink)] opacity-15'}`} />)}</div>
      {[0, 1, 2].map((k) => (
        <div key={k} className="flex items-center gap-2.5 rounded-md border border-[var(--ink)]/10 p-1.5">
          <i className={`${bar} size-8 shrink-0 rounded-md`} style={{ background: k % 2 ? 'var(--b)' : 'var(--a)' }} />
          <div className="flex flex-1 flex-col gap-1.5"><i className={`${bar} h-2 w-3/4 bg-[var(--ink)]`} /><i className={`${bar} h-1.5 w-1/2 bg-[var(--ink)] opacity-40`} /></div>
          <i className={`${bar} h-4 w-9 rounded-full bg-[var(--b)]`} />
        </div>
      ))}
    </div>
  )
}

function Gallery() {
  const tiles = [['a', 'row-span-2'], ['b', ''], ['ink', ''], ['b', 'row-span-2'], ['a', ''], ['ink', '']] as const
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-center gap-2"><i className={`${bar} size-4 bg-[var(--a)]`} /><i className={`${bar} ml-auto h-1.5 w-10 bg-[var(--ink)] opacity-40`} /></div>
      <div className="grid flex-1 grid-cols-3 grid-rows-3 gap-2">
        {tiles.map(([c, span], k) => <i key={k} className={`${bar} ${span} rounded-md`} style={{ background: c === 'ink' ? 'var(--ink)' : `var(--${c})`, opacity: c === 'ink' ? 0.16 : 1 }} />)}
      </div>
    </div>
  )
}

export const BODY: Record<Layout, () => React.ReactElement> = { showcase: Showcase, dashboard: Dashboard, list: List, gallery: Gallery }

/**
 * A sketch of the site that is built from what the person is typing, redrawn as the words change: the field decides the
 * colours and the layout. It is a guess made in the browser (no model, no cost) and says so.
 */
export function IdeaLive({ idea }: { idea: string }) {
  const t = useT()
  const sector = sectorOf(idea)
  const th = THEMES[sector]
  const Body = BODY[th.layout]
  const title = idea.trim().split(/\s+/).slice(0, 5).join(' ')
  return (
    <div className="glass ornate foil-live mx-auto w-full max-w-md overflow-hidden rounded-3xl lg:max-w-none" style={{ ['--bg' as string]: th.bg, ['--ink' as string]: th.ink, ['--a' as string]: th.a, ['--b' as string]: th.b }}>
      <div className="flex items-center gap-1.5 border-b border-white/10 bg-black/30 px-4 py-2.5" aria-hidden>
        <span className="size-2 rounded-full bg-[#ff6b8b]" />
        <span className="size-2 rounded-full bg-[#ffd166]" />
        <span className="size-2 rounded-full bg-primary" />
        <span className="num ml-3 truncate rounded-md bg-white/5 px-3 py-0.5 text-[11px] text-muted-foreground">{title.toLowerCase().replace(/[^a-z0-9çğıöşü]+/gi, '-').slice(0, 34)}.beta.gethereo.com</span>
      </div>
      <div className="aspect-[4/3] p-4 transition-colors duration-700" style={{ background: 'var(--bg)' }}>
        <div key={sector} className="h-full animate-[gh-rise_400ms_ease-out_both]" aria-hidden>
          <Body />
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-white/10 px-4 py-3">
        <span className="eyebrow !tracking-[0.18em]">{t(`sector.${sector}` as MessageKey)}</span>
        <span className="flex items-center gap-1.5" aria-hidden>
          {[th.bg, th.a, th.b, th.ink].map((c) => <span key={c} className="size-4 rounded-full border border-white/25 transition-colors duration-700" style={{ background: c }} />)}
        </span>
        <span className="ml-auto text-[11px] text-muted-foreground">{t('land.live.note')}</span>
      </div>
    </div>
  )
}

/** The same sketch, but in colours the architect actually chose (background, surface, accent, text, muted). */
export function themeFromPalette(sector: SectorKey, palette: string[]): (typeof THEMES)[SectorKey] {
  const base = THEMES[sector]
  if (palette.length < 3) return base
  return { bg: palette[0]!, ink: palette[3] ?? palette[1] ?? base.ink, a: palette[2] ?? base.a, b: palette[4] ?? palette[2] ?? base.b, layout: base.layout }
}
