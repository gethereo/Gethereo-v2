import { LIMITS } from '../config/limits'
import { runChecks, type CheckResult } from '../sandbox/checks'
import { checkFileSet } from '../sandbox/paths'
import type { Sandbox, SandboxProvider } from '../sandbox/types'
import { SandboxUnavailableError } from '../sandbox/types'
import { safeLog } from '../scrub'
import { createEventWriter } from './events'
import type { BuildStore, FinalStatus, PipelineInput } from './types'

export interface PipelineDeps {
  provider: SandboxProvider
  store: BuildStore
  now?: () => number
}

export interface PipelineResult {
  status: FinalStatus
  errorCode?: string
  results: CheckResult[]
}

/**
 * Builds a project inside the sandbox and checks it.
 * Guarantees: the sandbox is always killed; the build is settled exactly once;
 * anything other than success is refunded in full; every step is time-capped.
 */
export async function runBuild(deps: PipelineDeps, input: PipelineInput): Promise<PipelineResult> {
  const now = deps.now ?? Date.now
  const startedAt = now()
  const write = createEventWriter(deps.store)
  const remainingMs = () => LIMITS.build.wallClockMs - (now() - startedAt)

  let sandbox: Sandbox | undefined
  let sandboxStartedAt: number | undefined
  let status: FinalStatus = 'failed'
  let errorCode: string | undefined
  let results: CheckResult[] = []

  try {
    await deps.store.setStatus('building')
    await write({ type: 'status', payload: { status: 'building' } })

    const fileCheck = checkFileSet(input.files)
    if (!fileCheck.ok) {
      errorCode = `files_rejected:${fileCheck.reason}`
    } else {
      try {
        sandbox = await deps.provider.create({
          ttlMs: LIMITS.sandbox.ttlMs,
          memoryMb: LIMITS.sandbox.memoryMb,
          vcpus: LIMITS.sandbox.vcpus,
        })
        sandboxStartedAt = now()
      } catch (err) {
        errorCode = err instanceof SandboxUnavailableError ? 'sandbox_unavailable' : 'sandbox_error'
      }
    }

    if (sandbox) {
      await deps.store.setStatus('building', { sandboxId: sandbox.id })
      await sandbox.writeFiles(input.files)
      const outcome = await runChecks(sandbox, {
        now,
        remainingMs,
        shouldStop: () => deps.store.isStopRequested(),
        onStart: async (id) => {
          await deps.store.setStatus('checking')
          await write({ type: 'check', payload: { id, state: 'running' } })
        },
        onResult: (r) => write({ type: 'check', payload: { id: r.id, state: r.ok ? 'passed' : 'failed', ok: r.ok, durationMs: r.durationMs, log: r.log } }),
      })
      results = outcome.results
      if (outcome.ok) {
        status = 'succeeded'
      } else if (outcome.stopped) {
        status = 'stopped'
      } else if (outcome.budgetExhausted) {
        status = 'timed_out'
        errorCode = 'build_time_limit'
      } else {
        status = 'failed'
        errorCode = `check_failed:${outcome.failed}`
      }
    }
  } catch (err) {
    status = 'failed'
    errorCode = 'internal_error'
    // Never let a stack trace with a secret escape: store only a scrubbed, short message.
    try {
      await write({ type: 'log', payload: { log: safeLog(err instanceof Error ? err.message : 'unknown error', 500) } })
    } catch {
      /* the settle below still runs */
    }
  } finally {
    if (sandbox) {
      try {
        await sandbox.kill()
      } catch {
        /* the provider's own time limit destroys the sandbox anyway */
      }
    }
    const sandboxSeconds = sandboxStartedAt === undefined ? 0 : Math.max(0, Math.ceil((now() - sandboxStartedAt) / 1000))
    const succeeded = status === 'succeeded'
    await deps.store.settle({
      finalStatus: status,
      actualCredits: succeeded ? input.costCredits : 0,
      errorCode,
      sandboxSeconds,
      breakdown: { sandboxSeconds, checks: results.map((r) => ({ id: r.id, ok: r.ok, ms: r.durationMs })) },
    })
    await write({ type: 'status', payload: { status } }).catch(() => undefined)
  }
  return { status, errorCode, results }
}
