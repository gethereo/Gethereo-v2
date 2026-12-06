/**
 * The colour a person picks on the home page for their future site. The page itself changes colour at once (so the
 * choice can be felt), and the choice is added to the idea as a plain sentence, so the architect really uses it.
 */
export type VibeId = 'auto' | 'lime' | 'violet' | 'coral' | 'cyan' | 'amber' | 'rose'
export const VIBES: { id: VibeId; hue: number | null }[] = [
  { id: 'auto', hue: null },
  { id: 'lime', hue: 125 },
  { id: 'violet', hue: 300 },
  { id: 'coral', hue: 28 },
  { id: 'cyan', hue: 205 },
  { id: 'amber', hue: 82 },
  { id: 'rose', hue: 355 },
]

/** The CSS variables that re-colour the page for one vibe (none for "auto": the page keeps its own colour). */
export function vibeVars(id: VibeId): Record<string, string> {
  const hue = VIBES.find((v) => v.id === id)?.hue
  if (hue == null) return {}
  return {
    '--primary': `oklch(0.86 0.18 ${hue})`,
    '--primary-foreground': `oklch(0.2 0.05 ${hue})`,
    '--btn': `oklch(0.88 0.18 ${hue})`,
    '--btn-deep': `oklch(0.74 0.18 ${hue + 6})`,
    '--btn-hover': `oklch(0.93 0.16 ${hue})`,
    '--ring': `oklch(0.86 0.18 ${hue})`,
    '--accent-subtle': `oklch(0.86 0.18 ${hue} / 0.13)`,
    '--accent': `oklch(0.86 0.18 ${hue} / 0.11)`,
    '--aurora-3': `oklch(0.86 0.18 ${hue} / 0.14)`,
  }
}

/** The sentence added to the idea. Empty for "auto". */
export function vibeSentence(id: VibeId, colourName: string, prefix: string): string {
  return id === 'auto' ? '' : `\n\n${prefix} ${colourName}`
}
