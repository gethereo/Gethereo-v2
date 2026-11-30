import { Link } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, Download, GitBranch, Database, Layers, PenTool, Rocket, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LanguageSwitch } from '~/components/app/LanguageSwitch'
import { useT } from '~/i18n/context'
import type { MessageKey } from '~/i18n'

/** The headline word types itself out, rests, deletes and moves to the next. Static (first word) for people who prefer reduced motion. */
export function useRotatingWord(words: string[]): string {
  const [i, setI] = useState(0)
  const [n, setN] = useState(0)
  const [still, setStill] = useState(true) // static until the browser says motion is welcome (also keeps the server and client markup equal)
  useEffect(() => {
    setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])
  const word = words[i % words.length] ?? ''
  useEffect(() => {
    if (still) return
    const id = window.setTimeout(() => {
      if (n < word.length + 16) setN(n + 1)
      else {
        setN(0)
        setI((v) => v + 1)
      }
    }, n < word.length ? 60 : 100)
    return () => window.clearTimeout(id)
  }, [n, word, still])
  return still ? (words[0] ?? '') : word.slice(0, n)
}

const FLOW = [
  { icon: Layers, k: 1 }, { icon: PenTool, k: 2 }, { icon: ShieldCheck, k: 3 }, { icon: Rocket, k: 4 },
] as const

export function AgentFlow() {
  const t = useT()
  return (
    <section aria-labelledby="flow-title" className="mt-24">
      <h2 id="flow-title" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{t('land.flow.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">{t('land.flow.sub')}</p>
      <ol className="mt-10 grid gap-4 md:grid-cols-4">
        {FLOW.map(({ icon: Icon, k }, idx) => (
          <li key={k} className="relative rounded-2xl border border-white/10 bg-card/60 p-5">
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
      <h2 id="show-title" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{t('land.show.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">{t('land.show.sub')}</p>
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {SHOWCASE.map(({ slug, k }) => (
          <li key={slug}>
            <a href={`/s/${slug}`} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-2xl border border-white/10 bg-card/60 transition-all hover:border-primary/40 hover:shadow-[0_0_32px_-12px_var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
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
      <h2 id="own-title" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{t('land.own.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-muted-foreground">{t('land.own.sub')}</p>
      <ul className="mt-10 grid gap-4 md:grid-cols-3">
        {OWN.map(({ icon: Icon, k }) => (
          <li key={k} className="rounded-2xl border border-white/10 bg-card/60 p-5">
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
    <section aria-labelledby="status-title" className="mt-24 rounded-2xl border border-white/10 bg-card/60 p-6 sm:p-8">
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
          {!signedIn && <Link to="/login" className="hover:text-foreground">{t('land.footer.login')}</Link>}
          <LanguageSwitch />
        </nav>
      </div>
    </footer>
  )
}
