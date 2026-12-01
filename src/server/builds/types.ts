import type { BuildStatus, FinalStatus } from '../agent/types'
import type { SandboxFile } from '../sandbox/types'

export interface BuildRecord {
  id: string
  userId: string
  projectId: string
  kind: 'create' | 'edit'
  /** "starter" builds the starter project only; "ai" plans, writes and repairs code with a model. */
  mode: 'starter' | 'ai'
  /** The idea (create) or the change request (edit). */
  prompt: string
  fixRound: number
  tokensIn: number
  tokensOut: number
  modelCostUsd: number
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
  /** Holds the build for longer: called just before a slow model call, so a quick check step never blocks a takeover for minutes. */
  extendLease(buildId: string, leaseSeconds: number): Promise<void>
  /** Saves progress. `release` gives the build back so the next call can take it. */
  update(
    buildId: string,
    patch: { status?: BuildStatus; stepIndex?: number; sandboxId?: string; fixRound?: number },
    release: boolean,
  ): Promise<void>
  /** The plan and files of a running build. */
  loadArtifacts(buildId: string): Promise<{ spec: unknown | null; files: SandboxFile[] | null }>
  saveArtifacts(buildId: string, userId: string, data: { spec?: unknown; files?: SandboxFile[] }): Promise<void>
  /** Files of the project's current version (the starting point of an edit), or null. */
  loadCurrentFiles(projectId: string): Promise<SandboxFile[] | null>
  /** Keeps the packed preview page of a successful build. */
  savePreview(buildId: string, html: string): Promise<void>
  saveUsage(buildId: string, usage: { tokensIn: number; tokensOut: number; modelCostUsd: number }): Promise<void>
  /** Saves the build's files as the next version of the project. Safe to repeat. Returns the version number. */
  createVersion(buildId: string, summary: string): Promise<number>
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
