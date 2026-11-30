import { LIMITS } from '../config/limits'
import { safeLog } from '../scrub'
import type { Sandbox } from './types'

export type CheckId = 'install' | 'typecheck' | 'lint' | 'build' | 'smoke'

export interface CheckDef {
  id: CheckId
  command: string
  timeoutMs: number
}

/** Order matters: later checks need the earlier ones to pass. Install blocks lifecycle scripts on purpose. */
export const CHECKS: readonly CheckDef[] = [
  { id: 'install', command: 'npm install --no-audit --no-fund --ignore-scripts', timeoutMs: LIMITS.stepTimeoutMs.install },
  { id: 'typecheck', command: 'npm run typecheck', timeoutMs: LIMITS.stepTimeoutMs.typecheck },
  { id: 'lint', command: 'npm run lint', timeoutMs: LIMITS.stepTimeoutMs.lint },
  { id: 'build', command: 'npm run build', timeoutMs: LIMITS.stepTimeoutMs.build },
  { id: 'smoke', command: 'node scripts/smoke.mjs', timeoutMs: LIMITS.stepTimeoutMs.smoke },
]

export interface CheckResult {
  id: CheckId
  ok: boolean
  durationMs: number
  exitCode: number
  timedOut: boolean
  /** Scrubbed tail of the output, size-capped. */
  log: string
}

export interface RunChecksOptions {
  /** Called before each step; return true to stop (user pressed stop, or the build timed out). */
  shouldStop?: () => Promise<boolean> | boolean
  /** Milliseconds left in the overall build budget; each step is capped by it. */
  remainingMs?: () => number
  onStart?: (id: CheckId) => void | Promise<void>
  onResult?: (result: CheckResult) => void | Promise<void>
  now?: () => number
}

export interface RunChecksOutcome {
  ok: boolean
  /** First failing check, if any. */
  failed?: CheckId
  stopped?: boolean
  budgetExhausted?: boolean
  results: CheckResult[]
}

export async function runChecks(sandbox: Sandbox, options: RunChecksOptions = {}): Promise<RunChecksOutcome> {
  const now = options.now ?? Date.now
  const results: CheckResult[] = []
  for (const check of CHECKS) {
    if (options.shouldStop && (await options.shouldStop())) return { ok: false, stopped: true, results }
    const left = options.remainingMs ? options.remainingMs() : Number.POSITIVE_INFINITY
    if (left <= 0) return { ok: false, budgetExhausted: true, results }
    await options.onStart?.(check.id)
    const started = now()
    const timeoutMs = Math.max(1, Math.min(check.timeoutMs, left))
    let result: CheckResult
    try {
      const r = await sandbox.exec(check.command, { timeoutMs })
      result = {
        id: check.id,
        ok: r.exitCode === 0 && !r.timedOut,
        durationMs: now() - started,
        exitCode: r.exitCode,
        timedOut: r.timedOut,
        log: safeLog(`${r.stdout}\n${r.stderr}`.trim(), LIMITS.output.maxLogBytesPerStep),
      }
    } catch (err) {
      result = {
        id: check.id,
        ok: false,
        durationMs: now() - started,
        exitCode: -1,
        timedOut: false,
        log: safeLog(`sandbox error: ${err instanceof Error ? err.message : 'unknown'}`, LIMITS.output.maxLogBytesPerStep),
      }
    }
    results.push(result)
    await options.onResult?.(result)
    if (!result.ok) {
      const budgetExhausted = result.timedOut && timeoutMs < check.timeoutMs
      return { ok: false, failed: check.id, budgetExhausted: budgetExhausted || undefined, results }
    }
  }
  return { ok: true, results }
}
