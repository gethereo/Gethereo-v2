import { useSyncExternalStore } from 'react'
import type { SectorKey } from '~/lib/project'

/**
 * What the build panel knows while a project is being built (the architect's colours and the field), shared with the
 * preview panel next to it, which draws a live sketch from it until the real page is ready. A tiny store, no library.
 */
export type LiveBuild = { name: string; mood?: string; palette: string[]; sector: SectorKey } | null

let current: LiveBuild = null
const listeners = new Set<() => void>()

export function setLiveBuild(next: LiveBuild): void {
  if (JSON.stringify(next) === JSON.stringify(current)) return
  current = next
  listeners.forEach((l) => l())
}

export function useLiveBuild(): LiveBuild {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
    () => null,
  )
}
