import { scrubSecrets } from '../scrub'
import type {
  CreateSandboxOptions, ExecOptions, ExecResult, Sandbox, SandboxFile, SandboxProvider,
} from './types'
import { SandboxProviderError } from './types'

/**
 * Daytona provider, talking to Daytona's REST API with plain fetch (it runs on a Cloudflare Worker).
 *  - control plane: {apiUrl}/sandbox ...            (create, get, delete)
 *  - inside a sandbox: {toolboxProxyUrl}/{id}/...   (run commands, upload and download files)
 * Hard limits: every HTTP call has a timeout, the sandbox gets a server-side time-to-live,
 * and errors never contain the key.
 */
export const DAYTONA_API_URL = 'https://app.daytona.io/api'
export const HOME = '/home/daytona'
export const WORKDIR = `${HOME}/app`

export interface DaytonaConfig {
  apiKey: string
  apiUrl?: string
  fetchImpl?: typeof fetch
  /** Time allowed for a new sandbox to reach the "started" state. */
  startTimeoutMs?: number
  pollIntervalMs?: number
  sleep?: (ms: number) => Promise<void>
}

export class DaytonaError extends SandboxProviderError {
  constructor(
    code: 'unauthorized' | 'rate_limited' | 'quota' | 'not_found' | 'start_failed' | 'start_timeout' | 'http_error' | 'network_error',
    status?: number,
    detail?: string,
  ) {
    super(code, status, detail)
  }
}

/** A short, scrubbed excerpt of an error answer. Never includes request headers, so never the key. */
async function excerpt(res: Response): Promise<string | undefined> {
  try {
    const text = (await res.text()).replace(/\s+/g, ' ').trim()
    return text ? scrubSecrets(text).slice(0, 300) : undefined
  } catch {
    return undefined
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
    // Not `fetch` itself: stored on an object and called as `this.f(...)`, the Workers runtime refuses it ("Illegal invocation").
    const impl = cfg.fetchImpl
    this.f = impl ? (input, init) => impl(input, init) : (input, init) => fetch(input, init)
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
      // which call failed and how (no ids, no headers, so never the key)
      let where = 'request'
      try {
        where = `${(rest.method ?? 'GET').toUpperCase()} ${new URL(url).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, ':id')}`
      } catch {
        /* keep the generic label */
      }
      const what = err instanceof Error ? `${err.name}: ${err.message}` : 'error'
      throw Object.assign(new DaytonaError('network_error', undefined, scrubSecrets(`${where} ${what}`).slice(0, 200)), { timedOut: timeout })
    }
  }

  private async json<T>(res: Response): Promise<T> {
    if (!res.ok) {
      const detail = await excerpt(res)
      if (res.status === 401 || res.status === 403) throw new DaytonaError('unauthorized', res.status, detail)
      if (res.status === 429) throw new DaytonaError('rate_limited', 429, detail)
      if (res.status === 404) throw new DaytonaError('not_found', 404, detail)
      if (res.status === 402) throw new DaytonaError('quota', 402, detail)
      throw new DaytonaError('http_error', res.status, detail)
    }
    return (await res.json()) as T
  }

  async createSandbox(options: CreateSandboxOptions & { autoStopMinutes: number }): Promise<SandboxInfo> {
    // Size comes from the preset (snapshot). Daytona rejects cpu/memory/disk unless an image is given.
    const body = {
      ...(options.snapshot ? { snapshot: options.snapshot } : {}),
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

  /** A snapshot by name, or null when there is none. */
  async getSnapshot(name: string): Promise<{ state?: string; errorReason?: string } | null> {
    try {
      return await this.json<{ state?: string; errorReason?: string }>(await this.request(`${this.apiUrl}/snapshots/${encodeURIComponent(name)}`))
    } catch (err) {
      if (err instanceof DaytonaError && err.code === 'not_found') return null
      throw err
    }
  }

  async createSnapshot(body: Record<string, unknown>): Promise<unknown> {
    return this.json(await this.request(`${this.apiUrl}/snapshots`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 60_000 }))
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
    readonly snapshot?: string,
  ) {}

  async writeFiles(files: SandboxFile[]): Promise<void> {
    const dirs = [...new Set(files.map((f) => f.path.split('/').slice(0, -1).join('/')).filter(Boolean))]
    // The project folder does not exist yet, and a command whose working folder is missing cannot start at all
    // ("fork/exec /usr/bin/zsh: no such file or directory"), so this one runs from the home folder.
    const mk = await this.execAt(HOME, `mkdir -p ${['', ...dirs].map((d) => shellQuote(`${WORKDIR}/${d}`)).join(' ')}`, { timeoutMs: 30_000 })
    if (mk.exitCode !== 0) throw new DaytonaError('http_error', 500, scrubSecrets(`mkdir exit ${mk.exitCode}${mk.timedOut ? ' (timed out)' : ''}: ${(mk.stderr || mk.stdout).replace(/\s+/g, ' ').slice(0, 150)}`))
    for (let i = 0; i < files.length; i += 40) {
      const form = new FormData()
      files.slice(i, i + 40).forEach((f, idx) => {
        form.append(`files[${idx}].path`, `${WORKDIR}/${f.path}`)
        form.append(`files[${idx}].file`, new Blob([f.content]), f.path.split('/').pop() || 'file')
      })
      const res = await this.client.request(`${this.base}/files/bulk-upload`, { method: 'POST', body: form, timeoutMs: 60_000 })
      if (!res.ok) throw new DaytonaError(res.status === 401 || res.status === 403 ? 'unauthorized' : 'http_error', res.status, await excerpt(res))
    }
  }

  async exec(command: string, options: ExecOptions): Promise<ExecResult> {
    return this.execAt(options.cwd ? `${WORKDIR}/${options.cwd}` : WORKDIR, command, options)
  }

  private async execAt(cwd: string, command: string, options: ExecOptions): Promise<ExecResult> {
    const started = Date.now()
    try {
      const res = await this.client.request(`${this.base}/process/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          command,
          cwd,
          timeout: Math.max(1, Math.ceil(options.timeoutMs / 1000)),
        }),
        // a little longer than the command's own limit so the sandbox reports the timeout first
        timeoutMs: options.timeoutMs + 15_000,
      })
      if (!res.ok) throw new DaytonaError(res.status === 401 || res.status === 403 ? 'unauthorized' : 'http_error', res.status, await excerpt(res))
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
    if (!res.ok) throw new DaytonaError('http_error', res.status, await excerpt(res))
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
  /** A ready-made snapshot to try first (packages installed). Falls back to the normal start when it is not usable. */
  fastSnapshot?: string
  /** Overrides the snapshot asked for by the build ("default" asks for none, which means Daytona's default). */
  snapshot?: string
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
      let usedSnapshot: string | undefined
      try {
        // a plain Cloudflare variable can pick another Daytona snapshot ("default" = Daytona's own default) without a code change
        const snapshot = opts.snapshot === undefined ? options.snapshot : opts.snapshot === 'default' ? undefined : opts.snapshot
        const autoStopMinutes = opts.autoStopMinutes ?? 5
        if (!snapshot && opts.fastSnapshot) {
          // The ready-made snapshot (packages already installed). If it is not ready yet, or is refused, use the normal start.
          try {
            info = await client.createSandbox({ ...options, snapshot: opts.fastSnapshot, autoStopMinutes })
            usedSnapshot = opts.fastSnapshot
          } catch {
            info = await client.createSandbox({ ...options, snapshot: undefined, autoStopMinutes })
          }
        } else {
          info = await client.createSandbox({ ...options, snapshot, autoStopMinutes })
        }
      } catch (err) {
        throw toUnavailable(err)
      }
      try {
        const started = await client.waitUntilStarted(info.id, startTimeout, poll)
        return new DaytonaSandbox(started.id, toolboxBase(started), client, usedSnapshot)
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

/** Keeps the real reason (status and short message) instead of hiding it; a missing key is the only "unavailable". */
function toUnavailable(err: unknown): Error {
  if (err instanceof SandboxProviderError) return err
  return err instanceof Error ? new Error(scrubSecrets(err.message)) : new Error('sandbox_error')
}
