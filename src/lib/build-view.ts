// Pure helpers for showing a build: step states, error wording, receipt text. No server code here.
export const STEP_IDS = ['install', 'typecheck', 'lint', 'build', 'smoke'] as const
export type CheckStepId = (typeof STEP_IDS)[number]
export type StepId = 'plan' | 'write' | 'sandbox' | CheckStepId
export type StepState = 'pending' | 'running' | 'passed' | 'failed'

export interface StepView {
  id: StepId
  state: StepState
  durationMs?: number
  log?: string
}

type EventLike = { seq: number; type: string; payload: Record<string, unknown> }
export const FINAL_STATUSES = ['succeeded', 'failed', 'stopped', 'timed_out'] as const
export const isFinalStatus = (s: string) => (FINAL_STATUSES as readonly string[]).includes(s)

export interface FixView {
  round: number
  step: string
  state: 'running' | 'applied'
}

/** Repair rounds in order, each with its latest state. */
export function deriveFixes(events: EventLike[]): FixView[] {
  const rounds = new Map<number, FixView>()
  for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
    if (e.type !== 'fix' || typeof e.payload.round !== 'number') continue
    rounds.set(e.payload.round, { round: e.payload.round, step: String(e.payload.step ?? ''), state: e.payload.state === 'applied' ? 'applied' : 'running' })
  }
  return [...rounds.values()].sort((a, b) => a.round - b.round)
}

const isModelProblem = (code: string | null) => Boolean(code && (code.startsWith('ai_') || code === 'no_version'))

export function deriveSteps(
  build: { status: string; stepIndex: number; errorCode: string | null; mode?: string; kind?: string },
  events: EventLike[],
): StepView[] {
  const final = isFinalStatus(build.status)
  const ai = build.mode === 'ai'
  const checks = new Map<string, EventLike>()
  const seen = new Set<string>()
  for (const e of [...events].sort((a, b) => a.seq - b.seq)) {
    if (e.type === 'check' && typeof e.payload.id === 'string') checks.set(e.payload.id, e)
    if (e.type === 'status' && typeof e.payload.status === 'string') seen.add(e.payload.status)
  }
  const reachedSandbox = checks.size > 0 || build.stepIndex > 0 || seen.has('building')
  const steps: StepView[] = []

  if (ai) {
    const planned = reachedSandbox || seen.has('generating')
    const modelFailed = final && isModelProblem(build.errorCode)
    if (build.kind !== 'edit') {
      steps.push({ id: 'plan', state: planned ? 'passed' : modelFailed ? 'failed' : final ? 'pending' : 'running' })
    }
    const planDone = build.kind === 'edit' || planned
    steps.push({
      id: 'write',
      state: reachedSandbox ? 'passed' : modelFailed && planDone ? 'failed' : final ? 'pending' : planDone ? 'running' : 'pending',
    })
  }

  const sandboxProblem = build.errorCode?.startsWith('sandbox_') || build.errorCode?.startsWith('files_')
  let sandbox: StepState
  if (reachedSandbox) sandbox = 'passed'
  else if (final) sandbox = sandboxProblem ? 'failed' : build.status === 'succeeded' ? 'passed' : 'pending'
  else if (ai) sandbox = 'pending'
  else sandbox = build.status === 'queued' || build.status === 'building' ? 'running' : 'pending'
  steps.push({ id: 'sandbox', state: sandbox })

  for (const id of STEP_IDS) {
    const e = checks.get(id)
    let state: StepState = 'pending'
    if (e) {
      const p = e.payload.state
      state = p === 'passed' ? 'passed' : p === 'failed' ? 'failed' : 'running'
      if (state === 'running' && final) state = 'failed' // stopped or timed out while this step ran
    }
    steps.push({
      id, state,
      durationMs: typeof e?.payload.durationMs === 'number' ? e.payload.durationMs : undefined,
      log: typeof e?.payload.log === 'string' ? e.payload.log : undefined,
    })
  }
  return steps
}

/** Maps a stored error code to a translation key suffix and, for failed checks, the step. */
export function describeError(code: string | null): { key: string; step?: CheckStepId } {
  if (!code) return { key: 'unknown' }
  if (code.startsWith('check_failed:')) {
    const id = code.slice('check_failed:'.length)
    return { key: 'check_failed', step: (STEP_IDS as readonly string[]).includes(id) ? (id as CheckStepId) : undefined }
  }
  if (code.startsWith('files_rejected')) return { key: 'files_rejected' }
  const known = ['ai_unavailable', 'ai_unauthorized', 'ai_quota', 'ai_rate_limited', 'ai_model_rejected', 'ai_http_error', 'ai_network', 'ai_bad_output', 'ai_truncated', 'ai_budget_exceeded', 'ai_error', 'no_version', 'sandbox_unavailable', 'sandbox_error', 'sandbox_lost', 'sandbox_write_failed', 'sandbox_rejected', 'sandbox_unauthorized', 'sandbox_quota', 'sandbox_rate_limited', 'sandbox_start_timeout', 'sandbox_start_failed', 'sandbox_network', 'build_time_limit', 'internal_error']
  return { key: known.includes(code) ? code : 'unknown' }
}

export function receiptText(input: {
  id: string
  status: string
  estimated: number
  reserved: number
  charged: number
  refunded: number
  sandboxSeconds: number
  steps: StepView[]
  errorCode?: string | null
  detail?: string
}): string {
  const pad = (s: string, n: number) => s.padEnd(n, ' ')
  const lines = [`Gethereo build ${input.id.slice(0, 8)}  ${input.status}`, '']
  for (const s of input.steps) {
    const ms = s.durationMs !== undefined ? `${(s.durationMs / 1000).toFixed(1)}s` : ''
    lines.push(`${pad(s.id, 10)} ${pad(s.state, 8)} ${ms}`.trimEnd())
  }
  lines.push('', `${pad('estimated', 10)} ${input.estimated}`, `${pad('reserved', 10)} ${input.reserved}`,
    `${pad('charged', 10)} ${input.charged}`, `${pad('refunded', 10)} ${input.refunded}`,
    `${pad('sandbox', 10)} ${input.sandboxSeconds}s`)
  if (input.errorCode) lines.push('', `error      ${input.errorCode}`)
  if (input.detail) lines.push(`detail     ${input.detail}`)
  return lines.join('\n')
}

/** The most recent technical detail the runner recorded (for the receipt's "Details" line). */
export function lastDetail(events: { type: string; payload: Record<string, unknown> }[]): string | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!
    if (e.type === 'log' && !e.payload.blueprint && typeof e.payload.detail === 'string') return e.payload.detail
  }
  return undefined
}

export type BlueprintInfo = { name: string; mood?: string; palette: string[]; screens: number; files: number }

/** The architect's blueprint summary, if this build produced one (new projects only). */
export function lastBlueprint(events: { type: string; payload: Record<string, unknown> }[]): BlueprintInfo | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!
    const b = e.type === 'log' ? (e.payload.blueprint as Partial<BlueprintInfo> | undefined) : undefined
    if (b && typeof b.name === 'string' && Array.isArray(b.palette)) {
      return {
        name: b.name,
        mood: typeof b.mood === 'string' ? b.mood : undefined,
        palette: b.palette.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)).slice(0, 6),
        screens: Number(b.screens) || 0,
        files: Number(b.files) || 0,
      }
    }
  }
  return undefined
}

const WEIGHTS: Record<StepId, number> = { plan: 10, write: 25, sandbox: 10, install: 15, typecheck: 10, lint: 8, build: 12, smoke: 10 }

/** Real progress from the real step states (0 to 100): finished steps count fully, the running one half. */
export function buildProgress(steps: StepView[], status: string): number {
  if (status === 'succeeded') return 100
  const total = steps.reduce((n, s) => n + WEIGHTS[s.id], 0)
  if (total === 0) return 0
  const done = steps.reduce((n, s) => n + (s.state === 'passed' ? WEIGHTS[s.id] : s.state === 'running' && !isFinalStatus(status) ? WEIGHTS[s.id] / 2 : 0), 0)
  return Math.max(0, Math.min(99, Math.round((done / total) * 100)))
}

export type PhaseId = 'plan' | 'design' | 'write' | 'verify'
export interface PhaseView {
  id: PhaseId
  state: StepState
}

/** Four phases for the monitor: planning, design system, coding, building and verifying. Starter builds have only the last one; edits skip planning. */
export function derivePhases(steps: StepView[], build: { status: string; mode?: string; kind?: string }): PhaseView[] {
  const final = isFinalStatus(build.status)
  const get = (id: StepId) => steps.find((s) => s.id === id)?.state
  const verifySteps = steps.filter((s) => s.id !== 'plan' && s.id !== 'write')
  let verify: StepState
  if (verifySteps.some((s) => s.state === 'failed')) verify = 'failed'
  else if (build.status === 'succeeded' || verifySteps.every((s) => s.state === 'passed')) verify = 'passed'
  else if (verifySteps.some((s) => s.state === 'running' || s.state === 'passed')) verify = 'running'
  else if (build.mode === 'ai' ? get('write') === 'passed' && !final : !final) verify = 'running'
  else verify = 'pending'
  if (final && build.status !== 'succeeded' && verify === 'running') verify = 'failed'
  const phases: PhaseView[] = []
  if (build.mode === 'ai') {
    if (build.kind !== 'edit') {
      const plan = get('plan') ?? 'pending'
      phases.push({ id: 'plan', state: plan })
      // the design system (palette, file plan) is set the moment the blueprint arrives, so this stage follows the plan
      phases.push({ id: 'design', state: plan === 'passed' ? 'passed' : plan === 'failed' ? 'failed' : 'pending' })
    }
    phases.push({ id: 'write', state: get('write') ?? 'pending' })
  }
  phases.push({ id: 'verify', state: verify })
  return phases
}

export function formatTokens(n: number): string {
  if (n < 1000) return String(n)
  return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`
}
