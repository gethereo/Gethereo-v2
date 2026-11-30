// Test doubles. They live in tests/ only and are never imported by application code.
import type { ExecResult, Sandbox, SandboxFile, SandboxProvider } from '../../src/server/sandbox/types'
import { SandboxUnavailableError } from '../../src/server/sandbox/types'
import type { BuildStatus, BuildStore, SettleInput } from '../../src/server/agent/types'

export class FakeSandbox implements Sandbox {
  id = 'fake-sandbox-1'
  files = new Map<string, string>()
  commands: string[] = []
  killCount = 0
  /** command -> result; default is success. A function may also throw. */
  script = new Map<string, ExecResult | (() => Promise<ExecResult>)>()

  async writeFiles(files: SandboxFile[]) {
    for (const f of files) this.files.set(f.path, f.content)
  }
  async exec(command: string): Promise<ExecResult> {
    this.commands.push(command)
    const s = this.script.get(command)
    if (typeof s === 'function') return s()
    return s ?? { exitCode: 0, stdout: 'ok', stderr: '', timedOut: false }
  }
  async readFile(path: string) {
    return this.files.get(path) ?? null
  }
  async previewUrl() {
    return null
  }
  async kill() {
    this.killCount += 1
  }
}

export function fakeProvider(sandbox: FakeSandbox): SandboxProvider & { creates: number } {
  const p = {
    name: 'e2b' as const,
    creates: 0,
    async create() {
      p.creates += 1
      return sandbox
    },
    async connect() {
      return sandbox
    },
    async destroy() {
      sandbox.killCount += 1
    },
  }
  return p
}

export const failingProvider: SandboxProvider = {
  name: 'unavailable',
  async create() {
    throw new SandboxUnavailableError()
  },
  async connect() {
    throw new SandboxUnavailableError()
  },
  async destroy() {},
}

export class MemoryStore implements BuildStore {
  events: { type: string; payload: Record<string, unknown> }[] = []
  statuses: BuildStatus[] = []
  settled: SettleInput[] = []
  stopAfterChecks: number | null = null
  private polls = 0

  async appendEvent(e: { type: 'status' | 'log' | 'check' | 'fix' | 'cost'; payload: Record<string, unknown> }) {
    this.events.push(e)
  }
  async setStatus(status: BuildStatus) {
    this.statuses.push(status)
  }
  async isStopRequested() {
    this.polls += 1
    return this.stopAfterChecks !== null && this.polls > this.stopAfterChecks
  }
  async settle(input: SettleInput) {
    this.settled.push(input)
  }
}
