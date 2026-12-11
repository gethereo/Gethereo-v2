import { Link } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, Download, GitBranch, Database, Layers, PenTool, Rocket, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { LanguageSwitch } from '~/components/app/LanguageSwitch'
import { useT } from '~/i18n/context'
import type { MessageKey } from '~/i18n'

/** A label that swaps to the next word every few seconds. Static (first word) for people who prefer reduced motion. */
export function useRotatingWord(words: string[]): string {
  const [i, setI] = useState(0)
  const [still, setStill] = useState(true) // static until the browser says motion is welcome (also keeps the server and client markup equal)
  useEffect(() => {
    setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])
  useEffect(() => {
    if (still) return
    const id = window.setInterval(() => setI((v) => v + 1), 2600)
    return () => window.clearInterval(id)
  }, [still])
  return words[still ? 0 : i % words.length] ?? ''
}

const FLOW = [
  { icon: Layers, k: 1 }, { icon: PenTool, k: 2 }, { icon: ShieldCheck, k: 3 }, { icon: Rocket, k: 4 },
] as const

export function AgentFlow() {
  const t = useT()
  return (
    <section aria-labelledby="flow-title" className="mt-24">
      <p className="eyebrow text-center">I</p>
      <h2 id="flow-title" className="text-titanium mt-3 text-center text-2xl tracking-tight sm:text-4xl">{t('land.flow.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">{t('land.flow.sub')}</p>
      <ol className="mt-10 grid gap-4 md:grid-cols-4">
        {FLOW.map(({ icon: Icon, k }, idx) => (
          <li key={k} className="relative glass ornate glass-hover rounded-2xl p-5">
            <span className="num absolute right-4 top-4 text-xs text-muted-foreground">0{k}</span>
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon aria-hidden className="size-5" /></span>
            <h3 className="mt-4 text-base font-semibold">{t(`land.flow.${k}.t` as MessageKey)}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t(`land.flow.${k}.b` as MessageKey)}</p>
            {idx < FLOW.length - 1 && <ArrowRight aria-hidden className="absolute -right-3 top-1/2 hidden size-5 -translate-y-1/2 text-primary/60 md:block" />}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Real sites made by the engine: each card opens the live published site. The pictures are screenshots of those same sites. */
const SHOWCASE = [
  { slug: 'luks-bodrum-villalari-icin', k: 1 },
  { slug: 'finans-panel-nova', k: 4 },
  { slug: 'restoran-ege-sofrasi', k: 5 },
  { slug: 'fitness-studyo-pulse', k: 6 },
  { slug: 'dis-klinigi-dentara', k: 3 },
  { slug: 'dil-kursu-lingua', k: 7 },
  { slug: 'kapadokya-tur-acentesi', k: 8 },
  { slug: 'takim-proje-paneli', k: 9 },
  { slug: 'guzellik-salonu-rose', k: 10 },
] as const

export function Showcase() {
  const t = useT()
  return (
    <section aria-labelledby="show-title" className="mt-24">
      <p className="eyebrow text-center">II</p>
      <h2 id="show-title" className="text-titanium mt-3 text-center text-2xl tracking-tight sm:text-4xl">{t('land.show.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">{t('land.show.sub')}</p>
      <ul className="-mx-5 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-6 [scrollbar-width:none]">
        {SHOWCASE.map(({ slug, k }) => (
          <li key={slug} className="w-[82%] shrink-0 snap-center sm:w-[26rem]">
            <a href={`/s/${slug}`} target="_blank" rel="noopener noreferrer" className="glass ornate glass-hover group block overflow-hidden rounded-[1.75rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <img src={`/showcase/${slug}.jpg`} alt={t(`land.show.${k}.t` as MessageKey)} loading="lazy" width={1280} height={800} className="aspect-[8/5] w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]" />
              <div className="p-4">
                <h3 className="text-base font-semibold">{t(`land.show.${k}.t` as MessageKey)}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t(`land.show.${k}.b` as MessageKey)}</p>
                <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary">{t('land.show.open')} <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

const OWN = [{ icon: GitBranch, k: 1 }, { icon: Database, k: 2 }, { icon: Download, k: 3 }] as const

export function Ownership() {
  const t = useT()
  return (
    <section aria-labelledby="own-title" className="mt-24">
      <p className="eyebrow text-center">III</p>
      <h2 id="own-title" className="text-titanium mt-3 text-center text-2xl tracking-tight sm:text-4xl">{t('land.own.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">{t('land.own.sub')}</p>
      <ul className="mt-10 grid gap-4 md:grid-cols-3">
        {OWN.map(({ icon: Icon, k }) => (
          <li key={k} className="glass ornate glass-hover rounded-2xl p-5">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon aria-hidden className="size-5" /></span>
            <h3 className="mt-4 text-base font-semibold">{t(`land.own.${k}.t` as MessageKey)}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t(`land.own.${k}.b` as MessageKey)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function PlatformStatus() {
  const t = useT()
  return (
    <section aria-labelledby="status-title" className="glass ornate mt-24 rounded-2xl p-6 sm:p-8">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex size-2.5 rounded-full bg-success" /></span>
        <h2 id="status-title" className="text-lg font-semibold">{t('land.status.title')} · <span className="text-success">{t('land.status.live')}</span></h2>
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {[1, 2, 3, 4].map((n) => (
          <li key={n} className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            {t(`land.status.${n}` as MessageKey)}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Only links that lead somewhere real. */
export function SiteFooter({ signedIn }: { signedIn: boolean }) {
  const t = useT()
  return (
    <footer className="mt-24 border-t border-white/10 px-4 py-8">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 sm:flex-row">
        <p className="text-xs text-muted-foreground">{t('footer.note')}</p>
        <nav aria-label="Footer" className="flex items-center gap-5 text-sm text-muted-foreground">
          <Link to="/pricing" className="hover:text-foreground">{t('land.footer.pricing')}</Link>
          <Link to="/privacy" className="hover:text-foreground">{t('legal.privacy')}</Link>
          <Link to="/terms" className="hover:text-foreground">{t('legal.terms')}</Link>
          {!signedIn && <Link to="/login" className="hover:text-foreground">{t('land.footer.login')}</Link>}
          <LanguageSwitch />
        </nav>
      </div>
    </footer>
  )
}

const FIELDS = ['fintech', 'realestate', 'health', 'food', 'fitness', 'education', 'travel', 'commerce', 'creative', 'saas', 'auto'] as const

/** A slow band of the fields people build in. Decorative, so hidden from screen readers. */
export function FieldsTicker() {
  const t = useT()
  const row = FIELDS.map((f) => t(`sector.${f}` as MessageKey))
  return (
    <div aria-hidden className="relative mt-16 overflow-hidden border-y border-white/10 py-4 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
      <div className="marquee-track">
        {[0, 1].map((k) => (
          <div key={k} className="flex shrink-0 items-center">
            {row.map((name) => (
              <span key={`${k}-${name}`} className="flex items-center">
                <span className="num px-7 text-sm uppercase tracking-[0.3em] text-muted-foreground">{name}</span>
                <span className="size-1.5 rotate-45 bg-primary/70" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

const FAN = [
  { slug: 'luks-bodrum-villalari-icin', k: 1, cls: 'left-0 top-[14%] w-[62%] [--r:-9deg] [animation-delay:-2s] hover:-translate-x-2 hover:-translate-y-2', z: 'z-10' },
  { slug: 'fitness-studyo-pulse', k: 6, cls: 'right-0 top-[4%] w-[62%] [--r:8deg] [animation-delay:-4s] hover:translate-x-2 hover:-translate-y-2', z: 'z-10' },
  { slug: 'finans-panel-nova', k: 4, cls: 'left-[19%] top-[40%] w-[66%] [--r:-1.5deg]', z: 'z-20' },
] as const

/** Three real sites made by the engine, in three different worlds, fanned out and floating. Each opens the live site. */
export function SiteFan() {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  // the whole fan leans towards the pointer, like a held object
  const lean = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`)
    el.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - 0.5) * 9}deg`)
  }
  return (
    <div
      ref={ref}
      onPointerMove={lean}
      onPointerLeave={() => {
        ref.current?.style.setProperty('--ry', '0deg')
        ref.current?.style.setProperty('--rx', '0deg')
      }}
      className="relative mx-auto aspect-[5/5.2] w-full max-w-md transition-transform duration-200 ease-out [transform-style:preserve-3d] [transform:perspective(1100px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] lg:max-w-none"
    >
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(closest-side,oklch(0.66_0.25_305/0.28),transparent_72%)]" />
      {FAN.map(({ slug, k, cls, z }) => (
        <a
          key={slug}
          href={`/s/${slug}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t(`land.show.${k}.t` as MessageKey)}
          className={`fan-card glass ornate glass-hover absolute ${z} ${cls} block overflow-hidden rounded-2xl shadow-2xl`}
        >
          <div className="flex items-center gap-1.5 border-b border-white/10 bg-black/30 px-3 py-2" aria-hidden>
            <span className="size-1.5 rounded-full bg-[#ff6b8b]" />
            <span className="size-1.5 rounded-full bg-[#ffd166]" />
            <span className="size-1.5 rounded-full bg-primary" />
          </div>
          <img src={`/showcase/${slug}.jpg`} alt="" width={1280} height={800} className="aspect-[8/5.4] w-full object-cover object-top" />
        </a>
      ))}
    </div>
  )
}

/** A number that counts up once when it scrolls into view (at once for reduced motion). */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(to)
      return
    }
    let raf = 0
    const io = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 1400)
        setN(Math.round(to * (1 - Math.pow(1 - k, 3))))
        if (k < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [to])
  return <span ref={ref}>{n.toLocaleString()}</span>
}

/** Two real totals from the platform: successful builds and live sites. Hidden while there is nothing to count. */
export function StatsStrip({ stats }: { stats: { built: number; live: number } | null }) {
  const t = useT()
  if (!stats || stats.built < 1) return null
  return (
    <dl className="mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-6 text-center">
      {[
        { n: stats.built, label: t('land.stats.built') },
        { n: stats.live, label: t('land.stats.live') },
      ].map((s) => (
        <div key={s.label}>
          <dd className="text-gilded font-display text-4xl font-semibold tracking-tight sm:text-6xl"><CountUp to={s.n} /></dd>
          <dt className="eyebrow mt-2">{s.label}</dt>
        </div>
      ))}
    </dl>
  )
}
