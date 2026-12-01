import { useState } from 'react'
import { Rocket, ShieldCheck, Sparkles } from 'lucide-react'
import Photo from './components/Photo'
import { Badge, Button, ButtonLink, Card, Container, IconBadge, Input, Modal, Section, ThemeToggle, Toast } from './components/ui'
import { photo } from './lib/images'

const FEATURES = [
  { id: 'fast', icon: Rocket, title: 'Fast', text: 'Built and checked automatically.' },
  { id: 'reliable', icon: ShieldCheck, title: 'Reliable', text: 'Real code you own.' },
]

// The pattern every page follows: a two-column hero with a photo, filled buttons, bento cards with an icon.
// Every control does something real: a button changes state, a card opens a dialog, a form shows its result.
export default function App() {
  const [selected, setSelected] = useState<string | null>(null)
  const [clicks, setClicks] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const open = FEATURES.find((f) => f.id === selected)

  return (
    <main className="min-h-dvh bg-[var(--bg)] text-[var(--fg)]">
      <header className="flex justify-end px-4 pt-4 sm:px-6 lg:px-8">
        <ThemeToggle />
      </header>
      <Container className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-2">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight sm:text-4xl">
            <Sparkles aria-hidden className="size-8 text-primary" />
            My app
          </h1>
          <p className="mt-4 max-w-xl text-base text-[var(--muted)]">This project was set up with React, TypeScript, Vite and Tailwind.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button onClick={() => setClicks((n) => n + 1)}>Get started ({clicks})</Button>
            <ButtonLink variant="secondary" href="#features">Learn more</ButtonLink>
          </div>
        </div>
        <Photo src={photo('tech', 0, 1200)} alt="Workspace with a laptop" className="aspect-video w-full rounded-2xl object-cover" />
      </Container>
      <Section id="features" title="Features" subtitle="Each one in a card, with an icon. Press a card for details.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 sm:gap-6">
          {FEATURES.map((f) => (
            <button key={f.id} type="button" onClick={() => setSelected(f.id)} className="text-left">
              <Card>
                <IconBadge icon={f.icon} />
                <h3 className="text-lg font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">{f.text}</p>
              </Card>
            </button>
          ))}
        </div>
      </Section>
      <Section id="contact" title="Contact" subtitle="A form always shows its result.">
        <form
          className="flex max-w-md flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault()
            setToast('Thank you, we will be in touch.')
          }}
        >
          <div className="flex-1"><Input required type="email" placeholder="you@example.com" aria-label="Email" /></div>
          <Button type="submit">Send</Button>
        </form>
      </Section>
      <Modal open={open !== undefined} title={open?.title ?? ''} onClose={() => setSelected(null)}>
        <Badge tone="primary">New</Badge>
        <p className="mt-3 text-sm text-[var(--muted)]">{open?.text}</p>
      </Modal>
      <Toast message={toast} onClose={() => setToast(null)} />
    </main>
  )
}
