import { scrubSecrets } from '../scrub'
import type {
  CreateSandboxOptions, ExecOptions, ExecResult, Sandbox, SandboxFile, SandboxProvider,
} from './types'
import { SandboxUnavailableError } from './types'

/**
 * Daytona provider, talking to Daytona's REST API with plain fetch (it runs on a Cloudflare Worker).
 *  - control plane: {apiUrl}/sandbox ...            (create, get, delete)
 *  - inside a sandbox: {toolboxProxyUrl}/{id}/...   (run commands, upload and download files)
 * Hard limits: every HTTP call has a timeout, the sandbox gets a server-side time-to-live,
 * and errors never contain the key.
 */
export const DAYTONA_API_URL = 'https://app.daytona.io/api'
export const WORKDIR = '/home/daytona/app'

export interface DaytonaConfig {
  apiKey: string
  apiUrl?: string
  fetchImpl?: typeof fetch
  /** Time allowed for a new sandbox to reach the "started" state. */
  startTimeoutMs?: number
  pollIntervalMs?: number
  sleep?: (ms: number) => Promise<void>
}

export class DaytonaError extends Error {
  constructor(
    readonly code: 'unauthorized' | 'rate_limited' | 'quota' | 'not_found' | 'start_failed' | 'start_timeout' | 'http_error' | 'network_error',
    readonly status?: number,
  ) {
    super(`daytona_${code}${status ? `_${status}` : ''}`)
  }
}

const READY = 'started'
const DEAD_STATES = new Set(['error', 'build_failed', 'destroyed', 'destroying', 'archived', 'archiving'])

interface SandboxInfo {
  id: string
  state?: string
  toolboxProxyUrl?: string
  organizationId?: string
  errorReason?: string
}

export function toolboxBase(info: SandboxInfo): string {
  const raw = (info.toolboxProxyUrl ?? '').replace(/\/+$/, '')
  if (!raw) throw new DaytonaError('start_failed')
  return raw.includes('{sandboxId}') ? raw.replace('{sandboxId}', info.id) : `${raw}/${info.id}`
}

export class DaytonaClient {
  private readonly apiUrl: string
  private readonly f: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>

  constructor(private readonly cfg: DaytonaConfig) {
    this.apiUrl = (cfg.apiUrl ?? DAYTONA_API_URL).replace(/\/+$/, '')
    this.f = cfg.fetchImpl ?? fetch
    this.sleep = cfg.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
  }

  /** One HTTP call with a timeout. Never throws text that contains the key. */
  async request(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
    const { timeoutMs = 30_000, headers, ...rest } = init
    try {
      return await this.f(url, {
        ...rest,
        headers: { Authorization: `Bearer ${this.cfg.apiKey}`, ...(headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (err) {
      const timeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
      throw Object.assign(new DaytonaError('network_error'), { timedOut: timeout })
    }
  }

  private async json<T>(res: Response): Promise<T> {
    if (res.status === 401 || res.status === 403) throw new DaytonaError('unauthorized', res.status)
    if (res.status === 429) throw new DaytonaError('rate_limited', 429)
    if (res.status === 404) throw new DaytonaError('not_found', 404)
    if (res.status === 402) throw new DaytonaError('quota', 402)
    if (!res.ok) throw new DaytonaError('http_error', res.status)
    return (await res.json()) as T
  }

  async createSandbox(options: CreateSandboxOptions & { diskGb: number; autoStopMinutes: number }): Promise<SandboxInfo> {
    const body = {
      cpu: options.vcpus,
      memory: Math.ceil(options.memoryMb / 1024),
      disk: options.diskGb,
      autoStopInterval: options.autoStopMinutes,
      autoDeleteInterval: 0,
      ttlMinutes: Math.max(1, Math.ceil(options.ttlMs / 60_000)),
      public: false,
      labels: { app: 'gethereo-v2' },
    }
    const res = await this.request(`${this.apiUrl}/sandbox`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 60_000,
    })
    return this.json<SandboxInfo>(res)
  }

  async getSandbox(id: string): Promise<SandboxInfo> {
    return this.json<SandboxInfo>(await this.request(`${this.apiUrl}/sandbox/${encodeURIComponent(id)}`))
  }

  /** Deleting twice, or deleting something already gone, counts as success. */
  async deleteSandbox(id: string): Promise<void> {
    const res = await this.request(`${this.apiUrl}/sandbox/${encodeURIComponent(id)}`, { method: 'DELETE', timeoutMs: 30_000 })
    if (res.status === 404 || res.ok) return
    await this.json(res) // throws the right error
  }

  async waitUntilStarted(id: string, timeoutMs: number, pollMs: number): Promise<SandboxInfo> {
    const deadline = Date.now() + timeoutMs
    for (;;) {
      const info = await this.getSandbox(id)
      if (info.state === READY) return info
      if (info.state && DEAD_STATES.has(info.state)) throw new DaytonaError('start_failed')
      if (Date.now() >= deadline) throw new DaytonaError('start_timeout')
      await this.sleep(pollMs)
    }
  }
}

class DaytonaSandbox implements Sandbox {
  private killed = false
  constructor(
    readonly id: string,
    private readonly base: string,
    private readonly client: DaytonaClient,
  ) {}

  async writeFiles(files: SandboxFile[]): Promise<void> {
    const dirs = [...new Set(files.map((f) => f.path.split('/').slice(0, -1).join('/')).filter(Boolean))]
    const mk = await this.exec(`mkdir -p ${['', ...dirs].map((d) => shellQuote(`${WORKDIR}/${d}`)).join(' ')}`, { timeoutMs: 30_000 })
    if (mk.exitCode !== 0) throw new DaytonaError('http_error', 500)
    for (let i = 0; i < files.length; i += 40) {
      const form = new FormData()
      files.slice(i, i + 40).forEach((f, idx) => {
        form.append(`files[${idx}].path`, `${WORKDIR}/${f.path}`)
        form.append(`files[${idx}].file`, new Blob([f.content]), f.path.split('/').pop() || 'file')
      })
      const res = await this.client.request(`${this.base}/files/bulk-upload`, { method: 'POST', body: form, timeoutMs: 60_000 })
      if (!res.ok) throw new DaytonaError(res.status === 401 || res.status === 403 ? 'unauthorized' : 'http_error', res.status)
    }
  }

  async exec(command: string, options: ExecOptions): Promise<ExecResult> {
    const started = Date.now()
    try {
      const res = await this.client.request(`${this.base}/process/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          command,
          cwd: options.cwd ? `${WORKDIR}/${options.cwd}` : WORKDIR,
          timeout: Math.max(1, Math.ceil(options.timeoutMs / 1000)),
        }),
        // a little longer than the command's own limit so the sandbox reports the timeout first
        timeoutMs: options.timeoutMs + 15_000,
      })
      if (res.status === 401 || res.status === 403) throw new DaytonaError('unauthorized', res.status)
      if (!res.ok) throw new DaytonaError('http_error', res.status)
      const data = (await res.json()) as { exitCode?: number; result?: string }
      const exitCode = typeof data.exitCode === 'number' ? data.exitCode : -1
      const elapsed = Date.now() - started
      // Daytona ends a command that outlives its timeout; treat a non-zero exit near the limit as a timeout.
      const timedOut = exitCode !== 0 && elapsed >= options.timeoutMs - 1500
      return { exitCode, stdout: data.result ?? '', stderr: '', timedOut }
    } catch (err) {
      if (err instanceof DaytonaError && (err as DaytonaError & { timedOut?: boolean }).timedOut) {
        return { exitCode: -1, stdout: '', stderr: 'command did not answer in time', timedOut: true }
      }
      throw err
    }
  }

  async readFile(path: string): Promise<string | null> {
    const res = await this.client.request(`${this.base}/files/download?path=${encodeURIComponent(`${WORKDIR}/${path}`)}`)
    if (res.status === 404) return null
    if (!res.ok) throw new DaytonaError('http_error', res.status)
    return await res.text()
  }

  async previewUrl(): Promise<string | null> {
    return null // preview links need a signed token flow; added together with the live preview
  }

  async kill(): Promise<void> {
    if (this.killed) return
    await this.client.deleteSandbox(this.id)
    this.killed = true
  }
}

export function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`
}

export interface DaytonaProviderOptions extends DaytonaConfig {
  diskGb?: number
  autoStopMinutes?: number
}

export function createDaytonaProvider(opts: DaytonaProviderOptions): SandboxProvider & { client: DaytonaClient } {
  const client = new DaytonaClient(opts)
  const startTimeout = opts.startTimeoutMs ?? 90_000
  const poll = opts.pollIntervalMs ?? 1000
  return {
    name: 'daytona' as const,
    client,
    async create(options) {
      let info: SandboxInfo
      try {
        info = await client.createSandbox({ ...options, diskGb: opts.diskGb ?? 3, autoStopMinutes: opts.autoStopMinutes ?? 5 })
      } catch (err) {
        throw toUnavailable(err)
      }
      try {
        const started = await client.waitUntilStarted(info.id, startTimeout, poll)
        return new DaytonaSandbox(started.id, toolboxBase(started), client)
      } catch (err) {
        // Never leave a half-started sandbox behind.
        await client.deleteSandbox(info.id).catch(() => undefined)
        throw toUnavailable(err)
      }
    },
    async connect(id) {
      const info = await client.getSandbox(id)
      if (info.state !== READY) throw new DaytonaError('not_found')
      return new DaytonaSandbox(info.id, toolboxBase(info), client)
    },
    async destroy(id) {
      await client.deleteSandbox(id)
    },
  }
}

function toUnavailable(err: unknown): Error {
  if (err instanceof DaytonaError && (err.code === 'unauthorized' || err.code === 'quota' || err.code === 'rate_limited')) {
    return new SandboxUnavailableError()
  }
  return err instanceof Error ? new Error(scrubSecrets(err.message)) : new Error('sandbox_error')
}
