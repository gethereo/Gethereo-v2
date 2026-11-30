/**
 * Credit prices. Start from the v1 values and are always shown to the user BEFORE they confirm.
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

/**
 * Daytona list prices (official pricing page, checked 2026-11-30), per hour.
 * Used only to ESTIMATE what a build's sandbox time costs us; the real number is on the Daytona Spending page.
 */
export const DAYTONA_RATES_USD_PER_HOUR = {
  vcpu: 0.0504,
  memoryGib: 0.0162,
  storageGib: 0.000108,
  storageFreeGib: 5,
} as const

export function estimateSandboxUsd(
  seconds: number,
  size: { vcpus: number; memoryGib: number; diskGib: number },
): number {
  const r = DAYTONA_RATES_USD_PER_HOUR
  const perHour =
    size.vcpus * r.vcpu + size.memoryGib * r.memoryGib + Math.max(0, size.diskGib - r.storageFreeGib) * r.storageGib
  return Math.round(((Math.max(0, seconds) * perHour) / 3600) * 1_000_000) / 1_000_000
}
