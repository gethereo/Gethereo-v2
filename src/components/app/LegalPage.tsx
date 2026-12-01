import { Header } from '~/components/app/Header'
import { SiteFooter } from '~/components/app/LandingSections'
import { LEGAL, type LegalKey } from '~/i18n/legal'
import { useLocale } from '~/i18n/context'

/** A readable page for a legal text: one calm column, clear headings, the same titanium look as the rest of the studio. */
export function LegalPage({ doc, signedIn }: { doc: LegalKey; signedIn: boolean }) {
  const locale = useLocale()
  const d = LEGAL[doc][locale]
  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-8 pt-8 sm:pt-12">
        <article>
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">{d.title}</h1>
          <p className="num mt-2 text-xs text-muted-foreground">{d.updated}</p>
          <p className="mt-6 text-base leading-relaxed text-muted-foreground">{d.intro}</p>
          {d.sections.map((s, i) => (
            <section key={s.h} className="mt-10 border-t border-white/10 pt-6" aria-labelledby={`sec-${i}`}>
              <h2 id={`sec-${i}`} className="text-lg font-semibold text-foreground">{s.h}</h2>
              <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
                {s.p.map((p) => <p key={p}>{p}</p>)}
              </div>
            </section>
          ))}
        </article>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  )
}
