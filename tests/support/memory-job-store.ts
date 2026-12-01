// TEST ONLY: an in-memory build store that behaves like the database functions (lease, final states).
import type { BuildStatus } from '../../src/server/agent/types'
import type { BuildRecord, JobStore, SettleArgs } from '../../src/server/builds/types'
import type { SandboxFile } from '../../src/server/sandbox/types'

const FINAL = new Set(['succeeded', 'failed', 'stopped', 'timed_out'])

export class MemoryJobStore implements JobStore {
  rec: BuildRecord
  leased = false
  events: { type: string; payload: Record<string, unknown> }[] = []
  settled: SettleArgs[] = []
  statuses: BuildStatus[] = []
  failSettleOnce = false
  failVersion = false
  spec: unknown = null
  files: SandboxFile[] | null = null
  currentFiles: SandboxFile[] | null = null
  usage = { tokensIn: 0, tokensOut: 0, modelCostUsd: 0 }
  versions: { summary: string; files: SandboxFile[] | null }[] = []

  constructor(partial: Partial<BuildRecord> = {}, now: () => number = Date.now) {
    this.rec = {
      id: 'b1', userId: 'u1', projectId: 'p1', kind: 'create', mode: 'starter', prompt: 'starter build', fixRound: 0,
      tokensIn: 0, tokensOut: 0, modelCostUsd: 0, status: 'queued', stepIndex: 0,
      sandboxId: null, reservedCredits: 2, startedAt: now(), stopRequested: false, ...partial,
    }
  }
  async claim() {
    if (FINAL.has(this.rec.status) || this.leased) return null
    this.leased = true
    return { ...this.rec }
  }
  async extendLease() {}
  async update(_id: string, patch: { status?: BuildStatus; stepIndex?: number; sandboxId?: string; fixRound?: number }, release: boolean) {
    if (patch.status) {
      this.rec.status = patch.status
      this.statuses.push(patch.status)
    }
    if (patch.stepIndex !== undefined) this.rec.stepIndex = patch.stepIndex
    if (patch.sandboxId) this.rec.sandboxId = patch.sandboxId
    if (patch.fixRound !== undefined) this.rec.fixRound = patch.fixRound
    if (release) this.leased = false
  }
  async loadArtifacts() {
    return { spec: this.spec, files: this.files }
  }
  async saveArtifacts(_id: string, _user: string, data: { spec?: unknown; files?: SandboxFile[] }) {
    if (data.spec !== undefined) this.spec = data.spec
    if (data.files !== undefined) this.files = data.files
  }
  async loadCurrentFiles() {
    return this.currentFiles
  }
  previews: string[] = []
  async savePreview(_id: string, html: string) {
    this.previews.push(html)
  }
  async saveUsage(_id: string, usage: { tokensIn: number; tokensOut: number; modelCostUsd: number }) {
    this.usage = usage
    this.rec.tokensIn = usage.tokensIn
    this.rec.tokensOut = usage.tokensOut
    this.rec.modelCostUsd = usage.modelCostUsd
  }
  async createVersion(_id: string, summary: string) {
    if (this.failVersion) throw new Error('version_failed')
    if (this.versions.length === 0) this.versions.push({ summary, files: this.files })
    return this.versions.length
  }
  async appendEvent(_id: string, type: 'status' | 'log' | 'check' | 'fix' | 'cost', payload: Record<string, unknown>) {
    this.events.push({ type, payload })
  }
  async settle(_id: string, args: SettleArgs) {
    if (this.failSettleOnce) {
      this.failSettleOnce = false
      throw new Error('database unavailable')
    }
    if (this.settled.length === 0) this.settled.push(args)
    this.rec.status = args.finalStatus
    this.leased = false
  }
  async findStale() {
    return FINAL.has(this.rec.status) ? [] : [this.rec.id]
  }
  requestStop() {
    this.rec.stopRequested = true
  }
}
