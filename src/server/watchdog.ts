import { advanceBuild } from './builds/advance'
import { buildAdvanceDeps } from './builds/deps'
import { createAdminClient } from './db/admin'
import type { AppEnv } from './env'

/**
 * Runs every few minutes. Picks up builds nobody has advanced for a while (closed browser, crashed request)
 * and drives them on, so each one ends: finished, timed out, or refunded. Quiet when there is nothing to do.
 */
export async function runWatchdog(env: AppEnv): Promise<{ checked: number; finished: number }> {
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
