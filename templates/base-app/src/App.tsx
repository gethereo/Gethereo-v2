import { Rocket, ShieldCheck, Sparkles } from 'lucide-react'
import Photo from './components/Photo'
import { Button, ButtonLink, Card, Container, IconBadge, Section } from './components/ui'
import { photo } from './lib/images'

// The pattern every page follows: a two-column hero with a photo, filled buttons, and bento cards with an icon.
export default function App() {
  return (
    <main className="min-h-dvh bg-slate-950 text-slate-100">
      <Container className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-2">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight sm:text-4xl">
            <Sparkles aria-hidden className="size-8 text-primary" />
            My app
          </h1>
          <p className="mt-4 max-w-xl text-base text-slate-400">This project was set up with React, TypeScript, Vite and Tailwind.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button>Get started</Button>
            <ButtonLink variant="secondary" href="#features">Learn more</ButtonLink>
          </div>
        </div>
        <Photo src={photo('tech', 0, 1200)} alt="Workspace with a laptop" className="aspect-video w-full rounded-2xl object-cover" />
      </Container>
      <Section id="features" title="Features" subtitle="Each one in a card, with an icon.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 sm:gap-6">
          <Card>
            <IconBadge icon={Rocket} />
            <h3 className="text-lg font-semibold">Fast</h3>
            <p className="mt-1 text-sm text-slate-400">Built and checked automatically.</p>
          </Card>
          <Card>
            <IconBadge icon={ShieldCheck} />
            <h3 className="text-lg font-semibold">Reliable</h3>
            <p className="mt-1 text-sm text-slate-400">Real code you own.</p>
          </Card>
        </div>
      </Section>
    </main>
  )
}
