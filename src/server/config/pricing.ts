export { PRICES, estimateCredits, type BuildKind } from '../../lib/prices'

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
