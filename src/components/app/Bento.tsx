import { Download, GitBranch, Layers, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '~/i18n/context'
import { cn } from '~/lib/utils'

/** The landing page feature grid: what is actually inside a Gethereo build. Every claim here is something the product does today. */
export function Bento() {
  const t = useT()
  return (
    <section aria-labelledby="bento-title" className="mt-16">
      <h2 id="bento-title" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{t('bento.title')}</h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground sm:text-base">{t('bento.subtitle')}</p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-6">
        <Tile className="sm:col-span-4" icon={<Layers aria-hidden className="size-5" />} title={t('bento.arch.title')} body={t('bento.arch.body')}>
          <pre aria-hidden className="num mt-4 overflow-hidden rounded-lg border bg-background/50 p-3 text-[11px] leading-relaxed text-muted-foreground">{`src/
  App.tsx
  components/  PriceList.tsx  ContactForm.tsx
  lib/         supabase.ts
vite.config.ts  package.json  README.md`}</pre>
        </Tile>
        <Tile className="sm:col-span-2" icon={<ShieldCheck aria-hidden className="size-5" />} title={t('bento.heal.title')} body={t('bento.heal.body')}>
          <p aria-hidden className="num mt-4 space-y-0.5 rounded-lg border bg-background/50 p-3 text-[11px] leading-relaxed">
            <span className="block text-success">✓ typecheck</span>
            <span className="block text-warning">↻ repair 1</span>
            <span className="block text-success">✓ build</span>
          </p>
        </Tile>
        <Tile className="sm:col-span-3" icon={<GitBranch aria-hidden className="size-5" />} title={t('bento.git.title')} body={t('bento.git.body')} />
        <Tile className="sm:col-span-3" icon={<Download aria-hidden className="size-5" />} title={t('bento.own.title')} body={t('bento.own.body')} />
      </ul>
    </section>
  )
}

function Tile({ icon, title, body, className, children }: { icon: ReactNode; title: string; body: string; className?: string; children?: ReactNode }) {
  return (
    <li className={cn('studio-panel flex flex-col rounded-2xl p-5', className)}>
      <span className="inline-flex size-9 items-center justify-center rounded-lg bg-accent-subtle text-primary">{icon}</span>
      <h3 className="mt-3 text-base font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
      {children}
    </li>
  )
}
