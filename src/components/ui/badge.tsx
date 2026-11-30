import * as React from 'react'
import { cn } from '~/lib/utils'

const TONES = {
  neutral: 'bg-muted text-muted-foreground',
  accent: 'bg-accent-subtle text-primary',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-danger-subtle text-danger',
} as const

export type BadgeTone = keyof typeof TONES

/** Small status label (DESIGN.md: 22 px high, 6 px radius, 12 px text). Always carries a word, never colour alone. */
export function Badge({ tone = 'neutral', dot = false, className, children, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; dot?: boolean }) {
  return (
    <span className={cn('inline-flex h-[22px] items-center gap-1.5 rounded-sm px-2 text-xs font-medium', TONES[tone], className)} {...props}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

/** Build status to badge tone, exactly as DESIGN.md maps them. */
export function toneForStatus(status: string): BadgeTone {
  switch (status) {
    case 'succeeded': return 'success'
    case 'failed': return 'danger'
    case 'timed_out': case 'fixing': return 'warning'
    case 'planning': case 'generating': case 'building': case 'checking': return 'accent'
    default: return 'neutral'
  }
}
