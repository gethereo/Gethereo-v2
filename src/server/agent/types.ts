import type { SandboxFile } from '../sandbox/types'

export type BuildStatus =
  | 'queued' | 'planning' | 'generating' | 'building' | 'checking' | 'fixing'
  | 'succeeded' | 'failed' | 'stopped' | 'timed_out'

export type FinalStatus = Extract<BuildStatus, 'succeeded' | 'failed' | 'stopped' | 'timed_out'>

export interface SettleInput {
  finalStatus: FinalStatus
  /** Credits to keep. The store must never charge more than was reserved, and charges 0 unless succeeded. */
  actualCredits: number
  errorCode?: string
  sandboxSeconds: number
  breakdown: Record<string, unknown>
}

/** Everything the pipeline needs from storage. The Postgres version arrives with the server-side database access. */
export interface BuildStore {
  appendEvent(event: { type: 'status' | 'log' | 'check' | 'fix' | 'cost'; payload: Record<string, unknown> }): Promise<void>
  setStatus(status: BuildStatus, extra?: { sandboxId?: string; fixRound?: number }): Promise<void>
  isStopRequested(): Promise<boolean>
  /** Called exactly once per build, always, success or not. */
  settle(input: SettleInput): Promise<void>
}

export interface PipelineInput {
  files: SandboxFile[]
  /** What a successful build costs. */
  costCredits: number
}
