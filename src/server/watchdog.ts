import { advanceBuild } from './builds/advance'
import { buildAdvanceDeps } from './builds/deps'
import { createAdminClient } from './db/admin'
import type { AppEnv } from './env'
import { daytonaClient } from './sandbox/provider'
import { baseSnapshotName, ensureBaseSnapshot, snapshotState } from './sandbox/snapshot'
import { scrubSecrets } from './scrub'

/**
 * Runs every few minutes. Picks up builds nobody has advanced for a while (closed browser, crashed request)
 * and drives them on, so each one ends: finished, timed out, or refunded. Quiet when there is nothing to do.
 */
export async function runWatchdog(env: AppEnv): Promise<{ checked: number; finished: number }> {
  // The ready-made sandbox snapshot (packages installed) is prepared here, once; this call does nothing when it exists.
  try {
    const client = daytonaClient(env)
    if (client) {
      const before = await snapshotState(client)
      if (before === 'missing') {
        await ensureBaseSnapshot(client)
        console.log('snapshot requested', JSON.stringify({ name: baseSnapshotName() }))
      }
    }
  } catch (err) {
    console.error('snapshot FAILED', JSON.stringify({ detail: scrubSecrets(err instanceof Error ? `${err.name}: ${err.message}` : 'error').slice(0, 200), status: (err as { status?: number })?.status, extra: (err as { detail?: string })?.detail?.slice(0, 200) }))
  }
  const admin = createAdminClient(env)
  if (!admin) return { checked: 0, finished: 0 }
  const deps = buildAdvanceDeps(env, admin)
  let ids: string[]
  try {
    ids = await deps.store.findStale(90, 5)
  } catch {
    console.error('watchdog FAILED', JSON.stringify({ reason: 'stale_lookup' }))
    return { checked: 0, finished: 0 }
  }
  let finished = 0
  for (const id of ids) {
    try {
      const r = await advanceBuild(deps, id)
      if (r.state === 'done') finished += 1
    } catch {
      console.error('watchdog FAILED', JSON.stringify({ reason: 'advance_error' }))
    }
  }
  if (ids.length > 0) console.log('watchdog ok', JSON.stringify({ checked: ids.length, finished }))
  return { checked: ids.length, finished }
}
