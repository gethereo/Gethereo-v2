import { advanceBuild, type AdvanceDeps } from './builds/advance'
import { LIMITS } from './config/limits'
import { buildAdvanceDeps } from './builds/deps'
import { createAdminClient } from './db/admin'
import type { AppEnv } from './env'
import { daytonaClient } from './sandbox/provider'
import { baseSnapshotName, ensureBaseSnapshot, snapshotState } from './sandbox/snapshot'
import { scrubSecrets } from './scrub'

/**
 * Drives ONE build on, step after step, until it ends or another worker holds it (its lease), within the run caps.
 * This is what makes a build independent of the browser: the person can lock the phone or close the tab and the
 * server finishes the build, saves the version and the preview, and the project is ready when they come back.
 */
export async function driveBuild(deps: AdvanceDeps, id: string, opts: { maxSteps?: number; maxMs?: number; now?: () => number } = {}): Promise<'done' | 'idle' | 'capped'> {
  const now = opts.now ?? Date.now
  const started = now()
  for (let i = 0; i < (opts.maxSteps ?? LIMITS.watchdog.maxStepsPerRun); i++) {
    if (now() - started > (opts.maxMs ?? LIMITS.watchdog.maxRunMs)) return 'capped'
    const r = await advanceBuild(deps, id)
    if (r.state === 'done') return 'done'
    if (r.state === 'idle') return 'idle'
  }
  return 'capped'
}

/**
 * Runs every minute. Picks up builds nobody has advanced for a while (closed browser, crashed request)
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
    ids = await deps.store.findStale(LIMITS.watchdog.idleSeconds, 5)
  } catch {
    console.error('watchdog FAILED', JSON.stringify({ reason: 'stale_lookup' }))
    return { checked: 0, finished: 0 }
  }
  let finished = 0
  for (const id of ids) {
    try {
      if ((await driveBuild(deps, id)) === 'done') finished += 1
    } catch {
      console.error('watchdog FAILED', JSON.stringify({ reason: 'advance_error' }))
    }
  }
  if (ids.length > 0) console.log('watchdog ok', JSON.stringify({ checked: ids.length, finished }))
  return { checked: ids.length, finished }
}
