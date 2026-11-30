/**
 * The only door to a sandbox. Everything that runs model-written code goes through this interface,
 * so the provider (E2B) can be connected or replaced without touching the build logic.
 */
export interface SandboxFile {
  path: string
  content: string
}

export interface ExecResult {
  exitCode: number
  stdout: string
  stderr: string
  timedOut: boolean
}

export interface ExecOptions {
  timeoutMs: number
  cwd?: string
}

export interface Sandbox {
  readonly id: string
  writeFiles(files: SandboxFile[]): Promise<void>
  exec(command: string, options: ExecOptions): Promise<ExecResult>
  readFile(path: string): Promise<string | null>
  /** Public URL of a port inside the sandbox, or null if not available. */
  previewUrl(port: number): Promise<string | null>
  /** Must be safe to call more than once. */
  kill(): Promise<void>
}

export interface CreateSandboxOptions {
  ttlMs: number
  memoryMb: number
  vcpus: number
}

export type SandboxProviderName = 'unavailable' | 'daytona' | 'e2b'

export interface SandboxProvider {
  readonly name: SandboxProviderName
  create(options: CreateSandboxOptions): Promise<Sandbox>
  /** Re-attach to a sandbox created earlier (a build runs over several requests). Throws if it is gone. */
  connect(id: string): Promise<Sandbox>
  /** Delete a sandbox by id without attaching to it. Safe to repeat; a missing sandbox counts as deleted. */
  destroy(id: string): Promise<void>
}

export class SandboxUnavailableError extends Error {
  constructor() {
    super('sandbox_unavailable')
  }
}
