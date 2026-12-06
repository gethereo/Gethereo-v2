import { cn } from '~/lib/utils'

/** The assistant's small living mark: a ring of foil colours around a dark core. It spins while the assistant thinks. */
export function Orb({ active = false, className = '' }: { active?: boolean; className?: string }) {
  return <span aria-hidden className={cn('orb relative inline-block size-5 shrink-0 rounded-full', active && 'orb-active', className)} />
}
