import type { BuildStatus, FinalStatus } from '../agent/types'
import type { SandboxFile } from '../sandbox/types'

export interface BuildRecord {
  id: string
  userId: string
  projectId: string
  kind: 'create' | 'edit'
  status: BuildStatus
  stepIndex: number
  sandboxId: string | null
  reservedCredits: number
  /** Milliseconds since epoch. */
  startedAt: number
  stopRequested: boolean
}

export interface SettleArgs {
  finalStatus: FinalStatus
  actualCredits: number
  errorCode?: string
  sandboxSeconds: number
  breakdown: Record<string, unknown>
}

/** Storage the build runner needs. The Postgres version lives in supabase-store.ts. */
export interface JobStore {
  /** Takes the build for a short time. Null when it is finished, missing, or another worker holds it. */
  claim(buildId: string, leaseSeconds: number): Promise<BuildRecord | null>
  /** Saves progress. `release` gives the build back so the next call can take it. */
  update(
    buildId: string,
    patch: { status?: BuildStatus; stepIndex?: number; sandboxId?: string },
    release: boolean,
  ): Promise<void>
  appendEvent(buildId: string, type: 'status' | 'log' | 'check' | 'fix' | 'cost', payload: Record<string, unknown>): Promise<void>
  /** Charges or refunds and closes the build. Safe to call again. */
  settle(buildId: string, args: SettleArgs): Promise<void>
  /** Builds that nobody has advanced for a while (the watchdog drives these forward). */
  findStale(idleSeconds: number, limit: number): Promise<string[]>
}

export type AdvanceResult =
  | { state: 'idle' }
  | { state: 'progress'; status: BuildStatus }
  | { state: 'done'; status: FinalStatus; errorCode?: string }

export type FilesProvider = (rec: BuildRecord) => Promise<SandboxFile[]>
