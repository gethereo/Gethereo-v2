import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { getPublicStats } from '~/server/stats'
import { VoiceButton } from '~/components/app/VoiceButton'
import { IdeaLive } from '~/components/app/IdeaLive'
import { AgentFlow, FieldsTicker, SiteFan, StatsStrip, Ownership, PlatformStatus, Showcase, SiteFooter, useRotatingWord } from '~/components/app/LandingSections'
import { Label, Textarea } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import { useTypedPlaceholder } from '~/lib/use-typed-placeholder'
import { saveDraft } from '~/lib/draft'
import { VIBES, vibeSentence, vibeVars, type VibeId } from '~/lib/vibes'
import type { MessageKey } from '~/i18n'

export const Route = createFileRoute('/')({
  loader: async () => ({ stats: await getPublicStats().catch(() => null) }),
  component: Landing,
})

function Landing() {
  const t = useT()
  const navigate = useNavigate()
  const { session } = Route.useRouteContext()
  const { stats } = Route.useLoaderData()
  const signedIn = Boolean(session.user)
  const [idea, setIdea] = useState('')
  const [focused, setFocused] = useState(false)
  const placeholder = useTypedPlaceholder([t('hint.1'), t('hint.2'), t('hint.3')], !focused && idea === '')

  const [vibe, setVibe] = useState<VibeId>('auto')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    saveDraft(`${idea}${vibeSentence(vibe, t(`land.vibe.${vibe}` as MessageKey), t('land.vibe.prefix'))}`)
    void navigate({ to: signedIn ? '/projects' : '/login' })
  }

  const word = useRotatingWord([t('land.word.1'), t('land.word.2'), t('land.word.3'), t('land.word.4')])
  return (
    <div className="flex min-h-dvh flex-col" style={vibeVars(vibe) as CSSProperties}>
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-8 pt-10 sm:pt-16">
        <section className="flex flex-col items-center gap-12">
          <div className="flex w-full flex-col items-center text-center">
            <p className="eyebrow flex items-center gap-3">
              <span aria-hidden className="size-2 rotate-45 bg-primary shadow-[0_0_14px_var(--primary)]" />
              {t('land.eyebrow')}
            </p>
            <h1 className="text-gilded mt-6 max-w-4xl text-[2.1rem] leading-[1.06] sm:text-6xl lg:text-[4.6rem]">{t('land.hero.title')}</h1>
            <p className="mt-7 flex flex-wrap items-center justify-center gap-3 text-sm text-muted-foreground" aria-live="off">
              <span>{t('land.hero.lead')}</span>
              <span key={word} className="num inline-flex min-w-0 items-center rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1 text-xs tracking-wide text-primary animate-[gh-rise_300ms_ease-out_both] motion-reduce:animate-none">{word}</span>
            </p>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{t('land.hero.sub')}</p>
            <form onSubmit={onSubmit} className="glass ornate foil-live mt-10 flex w-full max-w-3xl flex-col gap-3 rounded-[2rem] p-4 text-left shadow-[0_30px_90px_-30px_var(--primary)]">
              <Label htmlFor="idea" className="sr-only">{t('idea.label')}</Label>
              <Textarea
                id="idea"
                value={idea}
                maxLength={2000}
                onChange={(e) => setIdea(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={placeholder}
                className="border-0 bg-transparent focus-visible:ring-0"
              />
              <div role="group" aria-label={t('land.vibe.title')} className="flex flex-wrap items-center justify-center gap-2 px-1 sm:justify-start">
                <span className="mr-1 text-xs text-muted-foreground">{t('land.vibe.title')}</span>
                {VIBES.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setVibe(v.id)}
                    aria-pressed={vibe === v.id}
                    aria-label={t(`land.vibe.${v.id}` as MessageKey)}
                    title={t(`land.vibe.${v.id}` as MessageKey)}
                    className={`size-7 rounded-full border-2 transition-transform duration-200 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${vibe === v.id ? 'scale-110 border-white' : 'border-white/20'}`}
                    style={{ background: v.hue == null ? 'conic-gradient(#ff8fa3, #aa6eff, #ffb36b, #7ee8ff, #ff8fa3)' : `oklch(0.82 0.19 ${v.hue})` }}
                  />
                ))}
                <VoiceButton value={idea} onChange={setIdea} />
              </div>
              <Button type="submit" size="lg" className="rounded-2xl">
                {t('idea.submit')}
              </Button>
            </form>
            <p className="mt-3 max-w-xl text-sm text-muted-foreground">{t('idea.cost')}</p>
          </div>
          <div className="w-full max-w-xl">{idea.trim().length >= 3 ? <IdeaLive idea={idea} /> : <SiteFan />}</div>
        </section>
        <FieldsTicker />
        <StatsStrip stats={stats} />
        <AgentFlow />
        <Showcase />
        <Ownership />
        <PlatformStatus />
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  )
}
