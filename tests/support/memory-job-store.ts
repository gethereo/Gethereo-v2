// TEST ONLY: an in-memory build store that behaves like the database functions (lease, final states).
import type { BuildStatus } from '../../src/server/agent/types'
import type { BuildRecord, JobStore, SettleArgs } from '../../src/server/builds/types'

const FINAL = new Set(['succeeded', 'failed', 'stopped', 'timed_out'])

export class MemoryJobStore implements JobStore {
  rec: BuildRecord
  leased = false
  events: { type: string; payload: Record<string, unknown> }[] = []
  settled: SettleArgs[] = []
  statuses: BuildStatus[] = []
  failSettleOnce = false

  constructor(partial: Partial<BuildRecord> = {}, now: () => number = Date.now) {
    this.rec = {
      id: 'b1', userId: 'u1', projectId: 'p1', kind: 'create', status: 'queued', stepIndex: 0,
      sandboxId: null, reservedCredits: 2, startedAt: now(), stopRequested: false, ...partial,
    }
  }
  async claim() {
    if (FINAL.has(this.rec.status) || this.leased) return null
    this.leased = true
    return { ...this.rec }
  }
  async update(_id: string, patch: { status?: BuildStatus; stepIndex?: number; sandboxId?: string }, release: boolean) {
    if (patch.status) {
      this.rec.status = patch.status
      this.statuses.push(patch.status)
    }
    if (patch.stepIndex !== undefined) this.rec.stepIndex = patch.stepIndex
    if (patch.sandboxId) this.rec.sandboxId = patch.sandboxId
    if (release) this.leased = false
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
