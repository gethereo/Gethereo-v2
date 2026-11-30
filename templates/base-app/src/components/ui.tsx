import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

/**
 * Ready-made building blocks with the finish every page must have. Use them instead of writing the classes again:
 * the page stays consistent, and the answer stays short. Colours come from @theme in src/index.css (primary, primary-foreground).
 */

/** The page body: centred, never stuck to the edges. */
export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>
}

type Variant = 'primary' | 'secondary'
const BUTTON: Record<Variant, string> = {
  primary: 'inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold shadow-lg hover:opacity-90 active:scale-95 transition-all',
  secondary: 'inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 font-semibold active:scale-95 transition-all',
}

/** A filled, obvious button. variant "primary" for the main action, "secondary" for the second one. */
export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`${BUTTON[variant]} ${className}`} {...props} />
}

/** The same look for a link. */
export function ButtonLink({ variant = 'primary', className = '', ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant }) {
  return <a className={`${BUTTON[variant]} ${className}`} {...props} />
}

/** The rounded square with an icon that starts a card. Pass a lucide-react icon component. */
export function IconBadge({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
      <Icon aria-hidden className="size-6" />
    </div>
  )
}

/** A bento card: surface, thin border, soft hover. Put an IconBadge first, then a title and one or two lines. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <article className={`rounded-2xl p-6 bg-slate-900/60 border border-slate-800 shadow-sm hover:border-primary/40 transition-all ${className}`}>{children}</article>
}

/** A page section with a title and an optional line under it, inside the centred container. */
export function Section({ id, title, subtitle, children }: { id?: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section id={id} className="py-14 sm:py-20">
      <Container>
        <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-3 max-w-2xl text-base text-slate-400">{subtitle}</p>}
        <div className="mt-8 sm:mt-10">{children}</div>
      </Container>
    </section>
  )
}

/** Fades in on the next frame, so the entrance is a plain CSS transition (no keyframes needed in index.css). */
function useShown(active: boolean): boolean {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!active) return
    const id = requestAnimationFrame(() => setShown(true))
    return () => {
      cancelAnimationFrame(id)
      setShown(false)
    }
  }, [active])
  return shown
}

/**
 * A dialog with a dark backdrop. The parent owns the state: <Modal open={selected !== null} onClose={() => setSelected(null)} title="...">.
 * Closes with the backdrop, the X button and the Escape key. Use it for every detail view and every booking or contact form.
 */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const shown = useShown(open)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div role="dialog" aria-modal="true" aria-label={title} onClick={onClose} className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`}>
      <div onClick={(e) => e.stopPropagation()} className={`max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl transition-all duration-200 ${shown ? 'translate-y-0 scale-100' : 'translate-y-2 scale-95'}`}>
        <div className="flex items-start justify-between gap-4">
          <h3 className="min-w-0 break-words text-lg font-semibold">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 text-slate-400 transition-colors hover:text-slate-100 focus-visible:ring-2 focus-visible:ring-primary">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

/** A pill navigation. <Tabs tabs={[{ id: 'all', label: 'All' }]} value={tab} onChange={setTab} /> then show the content of the active tab. */
export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-slate-800 bg-slate-900/60 p-1">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-primary ${t.id === value ? 'bg-primary text-primary-foreground' : 'text-slate-400 hover:text-slate-100'}`}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

const FIELD = 'w-full min-h-11 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-slate-100 placeholder:text-slate-500 transition-colors focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'

/** A text field with a label above it. Pass value and onChange like a normal input. */
export function Input({ label, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="block text-sm text-slate-300">
      {label && <span className="mb-1.5 block font-medium">{label}</span>}
      <input className={`${FIELD} ${className}`} {...props} />
    </label>
  )
}

/** The same field for longer text. */
export function Textarea({ label, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block text-sm text-slate-300">
      {label && <span className="mb-1.5 block font-medium">{label}</span>}
      <textarea rows={4} className={`${FIELD} ${className}`} {...props} />
    </label>
  )
}

type Tone = 'neutral' | 'primary' | 'success' | 'warning'
const TONES: Record<Tone, string> = {
  neutral: 'border-slate-700 bg-slate-800/60 text-slate-300',
  primary: 'border-primary/30 bg-primary/10 text-primary',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
}
/** A small pill for a status, a price or a label. */
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>
}

/**
 * A confirmation in the corner that goes away after 3 seconds. The parent keeps the message in state and clears it:
 * <Toast message={toast} onClose={() => setToast(null)} /> and setToast('Saved') after a submit. Renders nothing while message is null.
 */
export function Toast({ message, onClose }: { message: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return
    const id = window.setTimeout(onClose, 3000)
    return () => window.clearTimeout(id)
  }, [message, onClose])
  const shown = useShown(message !== null)
  if (!message) return null
  return (
    <div role="status" aria-live="polite" className={`fixed bottom-4 right-4 z-[60] max-w-[calc(100vw-2rem)] rounded-xl border border-primary/30 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-100 shadow-xl transition-all duration-200 ${shown ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}>
      {message}
    </div>
  )
}
