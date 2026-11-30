import type { LucideIcon } from 'lucide-react'
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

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
