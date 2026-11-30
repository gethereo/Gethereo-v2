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
  /** Name of the ready-made snapshot this sandbox started from, if it used one. */
  readonly snapshot?: string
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
  /** Provider image preset that has exactly this size (Daytona only allows custom sizes with an image). */
  snapshot?: string
}

export type SandboxProviderName = 'unavailable' | 'browser' | 'daytona' | 'e2b'

export interface SandboxProvider {
  readonly name: SandboxProviderName
  create(options: CreateSandboxOptions): Promise<Sandbox>
  /** Re-attach to a sandbox created earlier (a build runs over several requests). Throws if it is gone. */
  connect(id: string, files?: SandboxFile[]): Promise<Sandbox>
  /** Delete a sandbox by id without attaching to it. Safe to repeat; a missing sandbox counts as deleted. */
  destroy(id: string): Promise<void>
}

export class SandboxUnavailableError extends Error {
  constructor() {
    super('sandbox_unavailable')
  }
}

/** A failure reported by a sandbox provider. `code` is stable, `detail` is a short scrubbed message from the provider. */
export class SandboxProviderError extends Error {
  constructor(
    readonly code: string,
    readonly status?: number,
    readonly detail?: string,
  ) {
    super(`sandbox_${code}${status ? `_${status}` : ''}`)
  }
}

/** Turns any provider failure into the stable error code stored on the build. */
export function sandboxErrorCode(err: unknown): string {
  if (err instanceof SandboxUnavailableError) return 'sandbox_unavailable'
  if (err instanceof SandboxProviderError) {
    switch (err.code) {
      case 'unauthorized': return 'sandbox_unauthorized'
      case 'quota': return 'sandbox_quota'
      case 'rate_limited': return 'sandbox_rate_limited'
      case 'start_timeout': return 'sandbox_start_timeout'
      case 'start_failed': return 'sandbox_start_failed'
      case 'network_error': return 'sandbox_network'
      case 'http_error': return err.status === 400 || err.status === 422 ? 'sandbox_rejected' : 'sandbox_error'
    }
  }
  return 'sandbox_error'
}

export function sandboxErrorDetail(err: unknown): string | undefined {
  if (err instanceof SandboxProviderError) {
    const parts = [err.code, err.status ? `HTTP ${err.status}` : '', err.detail ?? ''].filter(Boolean)
    return parts.join(': ')
  }
  return err instanceof Error ? err.message : undefined
}
