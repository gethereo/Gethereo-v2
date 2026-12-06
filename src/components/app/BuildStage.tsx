import { BODY, themeFromPalette } from '~/components/app/IdeaLive'
import { useT } from '~/i18n/context'
import type { LiveBuild } from '~/lib/live-build'

/**
 * The preview panel while the first build runs: the site is sketched in the architect's real colours, with a light
 * scanning over it, until the real page replaces it. It shows only what is known (the colours and the field).
 */
export function BuildStage({ live }: { live: NonNullable<LiveBuild> }) {
  const t = useT()
  const th = themeFromPalette(live.sector, live.palette)
  const Body = BODY[th.layout]
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-6" aria-live="polite" aria-busy="true">
      <div className="glass ornate foil-live relative w-full max-w-xl overflow-hidden rounded-3xl" style={{ ['--bg' as string]: th.bg, ['--ink' as string]: th.ink, ['--a' as string]: th.a, ['--b' as string]: th.b }}>
        <div className="flex items-center gap-1.5 border-b border-white/10 bg-black/30 px-4 py-2.5" aria-hidden>
          <span className="size-2 rounded-full bg-[#ff6b8b]" />
          <span className="size-2 rounded-full bg-[#ffd166]" />
          <span className="size-2 rounded-full bg-primary" />
          <span className="num ml-3 truncate rounded-md bg-white/5 px-3 py-0.5 text-[11px] text-muted-foreground">{live.name}</span>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden p-5 transition-colors duration-700" style={{ background: 'var(--bg)' }}>
          <div className="h-full animate-[gh-rise_500ms_ease-out_both]" aria-hidden>
            <Body />
          </div>
          <div aria-hidden className="scanline pointer-events-none absolute inset-x-0 top-0 h-1/3 mix-blend-overlay" />
        </div>
      </div>
      <div className="text-center">
        <p className="shimmer text-sm font-medium">{t('stage.writing')}</p>
        {live.mood && <p className="mt-1 max-w-sm text-xs text-muted-foreground">{live.mood}</p>}
      </div>
    </div>
  )
}
