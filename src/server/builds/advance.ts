import { prepareEventPayload } from '../agent/events'
import type { FinalStatus } from '../agent/types'
import { LIMITS } from '../config/limits'
import { estimateSandboxUsd } from '../config/pricing'
import { CHECKS, runCheck } from '../sandbox/checks'
import { checkFileSet } from '../sandbox/paths'
import type { Sandbox, SandboxProvider } from '../sandbox/types'
import { sandboxErrorCode, sandboxErrorDetail } from '../sandbox/types'
import { safeLog } from '../scrub'
import type { AdvanceResult, BuildRecord, FilesProvider, JobStore } from './types'

/** How long one worker keeps a build before another may take over (a step can take up to 3 minutes). */
export const LEASE_SECONDS = 240

export interface AdvanceDeps {
  provider: SandboxProvider
  store: JobStore
  files: FilesProvider
  now?: () => number
}

/**
 * Moves a build forward by ONE small step, then lets go of it. Because progress lives in the database,
 * any request (the phone polling, or the watchdog) can continue a build, and a closed browser tab
 * never strands one.
 *
 * Guarantees: only one worker at a time (lease); the sandbox is always deleted when the build ends;
 * settled exactly once; anything but success is refunded in full; wall-clock budget and per-step caps.
 */
export async function advanceBuild(deps: AdvanceDeps, buildId: string): Promise<AdvanceResult> {
  const now = deps.now ?? Date.now
  const rec = await deps.store.claim(buildId, LEASE_SECONDS)
  if (!rec) return { state: 'idle' }

  const emit = (type: 'status' | 'log' | 'check' | 'fix' | 'cost', payload: Record<string, unknown>) =>
    deps.store.appendEvent(rec.id, type, prepareEventPayload(payload)).catch(() => undefined)

  const finish = async (status: FinalStatus, errorCode?: string): Promise<AdvanceResult> => {
    if (rec.sandboxId) {
      try {
        await deps.provider.destroy(rec.sandboxId)
      } catch {
        /* the provider's own time-to-live removes it anyway */
      }
    }
    const sandboxSeconds = Math.max(0, Math.ceil((now() - rec.startedAt) / 1000))
    await deps.store.settle(rec.id, {
      finalStatus: status,
      actualCredits: status === 'succeeded' ? rec.reservedCredits : 0,
      errorCode,
      sandboxSeconds: rec.sandboxId ? sandboxSeconds : 0,
      breakdown: {
        sandboxSeconds: rec.sandboxId ? sandboxSeconds : 0,
        sandboxUsdEstimate: rec.sandboxId
          ? estimateSandboxUsd(sandboxSeconds, { vcpus: LIMITS.sandbox.vcpus, memoryGib: LIMITS.sandbox.memoryMb / 1024, diskGib: LIMITS.sandbox.diskGb })
          : 0,
        stepsCompleted: rec.stepIndex,
      },
    })
    await emit('status', { status, ...(errorCode ? { error: errorCode } : {}) })
    return { state: 'done', status, errorCode }
  }

  try {
    if (rec.stopRequested) return await finish('stopped')
    const left = LIMITS.build.wallClockMs - (now() - rec.startedAt)
    if (left <= 0) return await finish('timed_out', 'build_time_limit')

    // Step 0: make the sandbox and put the project in it.
    if (!rec.sandboxId) return await setup(deps, rec, emit, finish)

    let sandbox: Sandbox
    try {
      sandbox = await deps.provider.connect(rec.sandboxId)
    } catch {
      return await finish('failed', 'sandbox_lost')
    }

    const check = CHECKS[rec.stepIndex]
    if (!check) return await finish('succeeded')

    await deps.store.update(rec.id, { status: 'checking' }, false)
    await emit('check', { id: check.id, state: 'running' })
    const timeoutMs = Math.max(1, Math.min(check.timeoutMs, left))
    const result = await runCheck(sandbox, check, { timeoutMs, now })
    await emit('check', { id: result.id, state: result.ok ? 'passed' : 'failed', ok: result.ok, durationMs: result.durationMs, log: result.log })

    if (!result.ok) {
      const cutByBudget = result.timedOut && timeoutMs < check.timeoutMs
      return await finish(cutByBudget ? 'timed_out' : 'failed', cutByBudget ? 'build_time_limit' : `check_failed:${check.id}`)
    }
    if (rec.stepIndex + 1 >= CHECKS.length) return await finish('succeeded')
    await deps.store.update(rec.id, { stepIndex: rec.stepIndex + 1 }, true)
    return { state: 'progress', status: 'checking' }
  } catch (err) {
    await emit('log', { log: safeLog(err instanceof Error ? err.message : 'unknown error', 500) })
    return await finish('failed', 'internal_error')
  }
}

async function setup(
  deps: AdvanceDeps,
  rec: BuildRecord,
  emit: (t: 'status' | 'log' | 'check' | 'fix' | 'cost', p: Record<string, unknown>) => Promise<unknown>,
  finish: (s: FinalStatus, e?: string) => Promise<AdvanceResult>,
): Promise<AdvanceResult> {
  const files = await deps.files(rec)
  const fileCheck = checkFileSet(files)
  if (!fileCheck.ok) return finish('failed', `files_rejected:${fileCheck.reason}`)

  let sandbox: Sandbox
  try {
    sandbox = await deps.provider.create({
      ttlMs: LIMITS.sandbox.ttlMs,
      memoryMb: LIMITS.sandbox.memoryMb,
      vcpus: LIMITS.sandbox.vcpus,
      snapshot: LIMITS.sandbox.snapshot,
    })
  } catch (err) {
    const code = sandboxErrorCode(err)
    const detail = safeLog(sandboxErrorDetail(err) ?? 'no detail', 400)
    // The real reason goes to the timeline (shown on the receipt) and to the server logs. Never the key.
    console.error('sandbox create FAILED', JSON.stringify({ code, detail }))
    await emit('log', { reason: code, detail })
    return finish('failed', code)
  }
  // Remember the sandbox BEFORE anything else can fail, so it can always be deleted.
  rec.sandboxId = sandbox.id
  await deps.store.update(rec.id, { status: 'building', sandboxId: sandbox.id }, false)
  await emit('status', { status: 'building' })
  try {
    await sandbox.writeFiles(files)
  } catch {
    return finish('failed', 'sandbox_write_failed')
  }
  await deps.store.update(rec.id, { stepIndex: 0 }, true)
  return { state: 'progress', status: 'building' }
}
