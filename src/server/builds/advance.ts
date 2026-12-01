import type { OpenRouter } from '../ai/openrouter'
import { AiError, UsageMeter } from '../ai/openrouter'
import { changedFiles } from '../ai/files'
import { blueprintSummary, designBlueprint, editProject, fixProject, writeProject, type CheckFailure, type Spec } from '../ai/generate'
import type { Models } from '../config/models'
import { PLATFORM } from '../sandbox/browser'
import { prepareEventPayload } from '../agent/events'
import type { FinalStatus } from '../agent/types'
import { LIMITS } from '../config/limits'
import { estimateSandboxUsd } from '../config/pricing'
import { CHECKS, runCheck } from '../sandbox/checks'
import { checkFileSet } from '../sandbox/paths'
import type { Sandbox, SandboxFile, SandboxProvider } from '../sandbox/types'
import { sandboxErrorCode, sandboxErrorDetail } from '../sandbox/types'
import { safeLog } from '../scrub'
import type { AdvanceResult, BuildRecord, FilesProvider, JobStore } from './types'

/** How long one worker keeps a build before another may take over (a step can take up to 3 minutes). */
/** Held while a model answers (the slowest step). */
export const LEASE_SECONDS = 240
/** Held by a quick step (a check): if the worker dies, another one takes over within a minute. */
export const SHORT_LEASE_SECONDS = 45

/** Checks that do not depend on each other: all of them are run before the model is asked to repair anything. */
const GATE = new Set(['typecheck', 'lint', 'build'])

export interface AiDeps {
  client: OpenRouter
  models: Models
}

export interface AdvanceDeps {
  provider: SandboxProvider
  store: JobStore
  /** The starter project files. */
  files: FilesProvider
  /** Model access. Without it, "ai" builds end cleanly with a refund. */
  ai?: AiDeps
  now?: () => number
}

type Emit = (type: 'status' | 'log' | 'check' | 'fix' | 'cost', payload: Record<string, unknown>) => Promise<unknown>

/** The stable code stored on the build for a model failure. */
export function aiErrorCode(err: unknown): string {
  return err instanceof AiError ? err.code : 'ai_error'
}

/**
 * Moves a build forward by ONE small step, then lets go of it. Because progress lives in the database,
 * any request (the phone polling, or the watchdog) can continue a build, and a closed browser tab
 * never strands one.
 *
 * Order for an "ai" build: plan, write the code, make the sandbox, run the checks; when a check fails
 * the model repairs the code (at most 3 rounds) and the checks run again.
 *
 * Guarantees: only one worker at a time (lease); the sandbox is always deleted when the build ends;
 * settled exactly once; anything but success is refunded in full; a successful build always has a saved
 * version; wall-clock budget, per-step caps and a model budget per build.
 */
export async function advanceBuild(deps: AdvanceDeps, buildId: string): Promise<AdvanceResult> {
  const now = deps.now ?? Date.now
  const rec = await deps.store.claim(buildId, SHORT_LEASE_SECONDS)
  if (!rec) return { state: 'idle' }

  const meter = new UsageMeter({ promptTokens: rec.tokensIn, completionTokens: rec.tokensOut, costUsd: rec.modelCostUsd })
  const emit: Emit = (type, payload) => deps.store.appendEvent(rec.id, type, prepareEventPayload(payload)).catch(() => undefined)
  let summary = rec.kind === 'edit' ? rec.prompt.slice(0, 200) : 'Starter project'

  const finish = async (status: FinalStatus, errorCode?: string): Promise<AdvanceResult> => {
    if (rec.sandboxId) {
      try {
        await deps.provider.destroy(rec.sandboxId)
      } catch {
        /* the provider's own time-to-live removes it anyway */
      }
    }
    // A success always leaves a saved version behind; if that fails the build is not a success.
    let versionNumber: number | undefined
    if (status === 'succeeded') versionNumber = await deps.store.createVersion(rec.id, summary)
    // the in-browser runtime has no machine behind it: only a remote sandbox has seconds and a price
    const remote = !!rec.sandboxId && !rec.sandboxId.startsWith('browser-')
    const sandboxSeconds = remote ? Math.max(0, Math.ceil((now() - rec.startedAt) / 1000)) : 0
    await deps.store.settle(rec.id, {
      finalStatus: status,
      actualCredits: status === 'succeeded' ? rec.reservedCredits : 0,
      errorCode,
      sandboxSeconds,
      breakdown: {
        sandboxSeconds,
        sandboxUsdEstimate: remote
          ? estimateSandboxUsd(sandboxSeconds, { vcpus: LIMITS.sandbox.vcpus, memoryGib: LIMITS.sandbox.memoryMb / 1024, diskGib: LIMITS.sandbox.diskGb })
          : 0,
        stepsCompleted: rec.stepIndex,
        fixRounds: rec.fixRound,
        tokensIn: meter.promptTokens,
        tokensOut: meter.completionTokens,
        modelCostUsd: meter.costUsd,
        ...(versionNumber ? { version: versionNumber } : {}),
      },
    })
    await emit('status', { status, ...(errorCode ? { error: errorCode } : {}) })
    return { state: 'done', status, errorCode }
  }

  const failAi = async (err: unknown): Promise<AdvanceResult> => {
    const code = aiErrorCode(err)
    const detail = err instanceof AiError ? [err.code, err.status ? `HTTP ${err.status}` : '', err.detail ?? ''].filter(Boolean).join(': ') : 'model error'
    console.error('model call FAILED', JSON.stringify({ code, detail: safeLog(detail, 300) }))
    await emit('log', { reason: code, detail: safeLog(detail, 400) })
    return finish('failed', code)
  }

  const saveUsage = () => deps.store.saveUsage(rec.id, { tokensIn: meter.promptTokens, tokensOut: meter.completionTokens, modelCostUsd: meter.costUsd })

  try {
    if (rec.stopRequested) return await finish('stopped')
    const left = LIMITS.build.wallClockMs - (now() - rec.startedAt)
    if (left <= 0) return await finish('timed_out', 'build_time_limit')

    let files: SandboxFile[] | null = null
    let spec: unknown = null
    if (rec.mode === 'ai') {
      if (!deps.ai) return await finish('failed', 'ai_unavailable')
      const art = await deps.store.loadArtifacts(rec.id)
      files = art.files
      spec = art.spec
      const ctx = { ai: deps.ai.client, meter, models: deps.ai.models }
      if (!files) {
        let stage: 'plan' | 'write' | 'edit' = 'write'
        await deps.store.extendLease(rec.id, LEASE_SECONDS)
        // Phase 1: plan (new projects) and write the code. No sandbox exists yet, so nothing costs sandbox time.
        try {
          if (rec.kind === 'edit') {
            await deps.store.update(rec.id, { status: 'generating' }, false)
            await emit('status', { status: 'generating' })
            const current = await deps.store.loadCurrentFiles(rec.projectId)
            if (!current) return await finish('failed', 'no_version')
            const next = await editProject(ctx, rec.prompt, current)
            await deps.store.saveArtifacts(rec.id, rec.userId, { files: next })
            stage = 'edit'
          } else if (!spec) {
            await deps.store.update(rec.id, { status: 'planning' }, false)
            await emit('status', { status: 'planning' })
            const planned = await designBlueprint(ctx, rec.prompt)
            await deps.store.saveArtifacts(rec.id, rec.userId, { spec: planned })
            await emit('log', { detail: `blueprint: ${planned.name}`, blueprint: blueprintSummary(planned) })
            stage = 'plan'
          } else {
            await deps.store.update(rec.id, { status: 'generating' }, false)
            await emit('status', { status: 'generating' })
            const starter = await deps.files(rec)
            const written = await writeProject(ctx, spec as Spec, rec.prompt, starter)
            await deps.store.saveArtifacts(rec.id, rec.userId, { files: written })
            stage = 'write'
          }
          await saveUsage()
          // running totals after each model stage: the difference to the previous event is what that stage spent
          await emit('cost', { stage, tokens: meter.totalTokens, promptTokens: meter.promptTokens, completionTokens: meter.completionTokens, usd: meter.costUsd })
        } catch (err) {
          await saveUsage().catch(() => undefined)
          return await failAi(err)
        }
        await deps.store.update(rec.id, {}, true)
        return { state: 'progress', status: 'generating' }
      }
      summary = (spec as { summary?: string } | null)?.summary?.slice(0, 200) ?? summary
    }

    // Step 0: make the sandbox and put the project in it.
    if (!rec.sandboxId) {
      const projectFiles = files ?? (await deps.files(rec))
      if (!files) await deps.store.saveArtifacts(rec.id, rec.userId, { files: projectFiles })
      return await setup(deps, rec, projectFiles, emit, finish)
    }

    let sandbox: Sandbox
    try {
      // the in-process provider rebuilds its files from what is stored; a remote one ignores them
      sandbox = await deps.provider.connect(rec.sandboxId, files ?? (rec.mode === 'ai' ? undefined : await deps.files(rec)))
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
      if (cutByBudget) return await finish('timed_out', 'build_time_limit')
      // The model may repair code problems. A failed install is about packages, which it may not change.
      const repairable = rec.mode === 'ai' && deps.ai && files && check.id !== 'install' && rec.fixRound < LIMITS.maxFixRounds
      // A failure of our own machinery (marked [platform]) is not the project's fault: no model repair, the build ends and is refunded.
      if (repairable && result.log.startsWith(PLATFORM)) {
        await emit('log', { detail: `platform check failed: ${safeLog(result.log, 200)}`, reason: 'platform_check_failed' })
        return await finish('failed', 'internal_error')
      }
      if (repairable) {
        // ONE repair round for ALL the problems: the type check, the lint and the build do not depend on each other,
        // so the ones after the first failure are run now, and the model gets one combined report.
        const failures: CheckFailure[] = [{ step: result.id, log: result.log }]
        if (GATE.has(check.id)) {
          for (let j = rec.stepIndex + 1; j < CHECKS.length && GATE.has(CHECKS[j]!.id); j++) {
            const next = CHECKS[j]!
            const room = LIMITS.build.wallClockMs - (now() - rec.startedAt)
            if (room <= 0) return await finish('timed_out', 'build_time_limit')
            await emit('check', { id: next.id, state: 'running' })
            const r = await runCheck(sandbox, next, { timeoutMs: Math.max(1, Math.min(next.timeoutMs, room)), now })
            await emit('check', { id: r.id, state: r.ok ? 'passed' : 'failed', ok: r.ok, durationMs: r.durationMs, log: r.log })
            if (!r.ok) {
              if (r.timedOut && room < next.timeoutMs) return await finish('timed_out', 'build_time_limit')
              failures.push({ step: r.id, log: r.log })
            }
          }
        }
        const round = rec.fixRound + 1
        await deps.store.update(rec.id, { status: 'fixing', fixRound: round }, false)
        await emit('fix', { round, step: failures[0]!.step, steps: failures.map((f) => f.step), state: 'running' })
        try {
          await deps.store.extendLease(rec.id, LEASE_SECONDS)
          const fixed = await fixProject({ ai: deps.ai!.client, meter, models: deps.ai!.models }, failures, files!, round)
          const changed = changedFiles(files!, fixed)
          const fileCheck = checkFileSet(fixed)
          if (!fileCheck.ok) return await finish('failed', `files_rejected:${fileCheck.reason}`)
          await sandbox.writeFiles(changed)
          await deps.store.saveArtifacts(rec.id, rec.userId, { files: fixed })
          await saveUsage()
          await emit('fix', { round, step: failures[0]!.step, steps: failures.map((f) => f.step), state: 'applied', changed: changed.map((f) => f.path).slice(0, 20) })
        } catch (err) {
          await saveUsage().catch(() => undefined)
          return await failAi(err)
        }
        // Code changed: run the checks again from the type check (the install is still valid).
        await deps.store.update(rec.id, { stepIndex: 1 }, true)
        return { state: 'progress', status: 'fixing' }
      }
      if (rec.mode === 'ai') await emit('log', { detail: `no more repairs (${rec.fixRound} of ${LIMITS.maxFixRounds} used)` })
      return await finish('failed', `check_failed:${check.id}`)
    }
    if (rec.stepIndex + 1 >= CHECKS.length) {
      await capturePreview(sandbox, deps, rec.id, emit)
      return await finish('succeeded')
    }
    await deps.store.update(rec.id, { stepIndex: rec.stepIndex + 1 }, true)
    return { state: 'progress', status: 'checking' }
  } catch (err) {
    await emit('log', { log: safeLog(err instanceof Error ? err.message : 'unknown error', 500) })
    return await finish('failed', 'internal_error')
  }
}

/**
 * Packs the finished build into one html page and keeps it for the preview. Best effort: a missing preview
 * never fails an otherwise good build, it only means the version has no preview.
 */
async function capturePreview(sandbox: Sandbox, deps: AdvanceDeps, buildId: string, emit: Emit): Promise<void> {
  try {
    const r = await sandbox.exec('node scripts/pack-preview.mjs', { timeoutMs: LIMITS.stepTimeoutMs.preview })
    if (r.exitCode !== 0) throw new Error(`packer exit ${r.exitCode}: ${safeLog(`${r.stdout}\n${r.stderr}`.trim(), 200)}`)
    const html = await sandbox.readFile('dist/preview.html')
    if (!html) throw new Error('no preview file')
    const bytes = new TextEncoder().encode(html).length
    if (bytes > LIMITS.output.maxPreviewBytes) throw new Error('preview too large')
    if (!html.includes('id="root"')) throw new Error('preview has no root element')
    await deps.store.savePreview(buildId, html)
    await emit('log', { detail: `preview captured (${Math.ceil(bytes / 1024)} KB)` })
  } catch (err) {
    await emit('log', { detail: `preview not captured: ${safeLog(err instanceof Error ? err.message : 'error', 200)}` })
  }
}

async function setup(
  deps: AdvanceDeps,
  rec: BuildRecord,
  files: SandboxFile[],
  emit: Emit,
  finish: (s: FinalStatus, e?: string) => Promise<AdvanceResult>,
): Promise<AdvanceResult> {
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
  await emit('log', { info: sandbox.snapshot ? `workspace: fast start from ${sandbox.snapshot}` : 'workspace: standard start' })
  await deps.store.update(rec.id, { status: 'building', sandboxId: sandbox.id }, false)
  await emit('status', { status: 'building' })
  try {
    await sandbox.writeFiles(files)
  } catch (err) {
    const detail = safeLog(sandboxErrorDetail(err) ?? (err instanceof Error ? `${err.name}: ${err.message}` : 'no detail'), 400)
    console.error('sandbox write FAILED', JSON.stringify({ detail }))
    await emit('log', { reason: 'sandbox_write_failed', detail })
    return finish('failed', 'sandbox_write_failed')
  }
  await deps.store.update(rec.id, { stepIndex: 0 }, true)
  return { state: 'progress', status: 'building' }
}
