import { useState } from 'react'
import { Rocket, ShieldCheck, Sparkles, X } from 'lucide-react'
import Photo from './components/Photo'
import { Button, ButtonLink, Card, Container, IconBadge, Section } from './components/ui'
import { photo } from './lib/images'

type DetailProps = { title: string; text: string; onClose: () => void }

// A dialog the parent opens: the parent owns the state, the child only calls the callback it was given (onClose).
function Detail({ title, text, onClose }: DetailProps) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-slate-100">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-400">{text}</p>
      </div>
    </div>
  )
}

const FEATURES = [
  { id: 'fast', icon: Rocket, title: 'Fast', text: 'Built and checked automatically.' },
  { id: 'reliable', icon: ShieldCheck, title: 'Reliable', text: 'Real code you own.' },
]

// The pattern every page follows: a two-column hero with a photo, filled buttons, bento cards with an icon.
// Every control does something real: a button changes state, a card opens a dialog, a form shows its result.
export default function App() {
  const [selected, setSelected] = useState<string | null>(null)
  const [clicks, setClicks] = useState(0)
  const [sent, setSent] = useState(false)
  const open = FEATURES.find((f) => f.id === selected)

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
                <p className="mt-1 text-sm text-slate-400">{f.text}</p>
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
            setSent(true)
          }}
        >
          <input required type="email" placeholder="you@example.com" className="min-h-11 flex-1 rounded-xl border border-slate-800 bg-slate-900 px-4" />
          <Button type="submit">Send</Button>
        </form>
        {sent && <p role="status" className="mt-3 text-sm text-primary">Thank you, we will be in touch.</p>}
      </Section>
      {open && <Detail title={open.title} text={open.text} onClose={() => setSelected(null)} />}
    </main>
  )
}
