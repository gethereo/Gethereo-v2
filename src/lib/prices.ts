/**
 * Credit prices (safe to show in the browser, no secrets). Start from the v1 values and are always shown to the user BEFORE they confirm.
 * A real build is never charged above its reserved estimate.
 */
export const PRICES = {
  create: 2,
  edit: 1,
} as const

export type BuildKind = keyof typeof PRICES

export function estimateCredits(kind: BuildKind): number {
  return PRICES[kind]
}

