// TEST ONLY: runs commands in a temporary local folder so the real check pipeline can be proven
// against the real starter project. Never used by application code.
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { ExecOptions, ExecResult, Sandbox, SandboxFile } from '../../src/server/sandbox/types'

export class LocalDirSandbox implements Sandbox {
  readonly id: string
  private constructor(private dir: string) {
    this.id = 'local-' + dir.split('/').pop()
  }
  static async create() {
    return new LocalDirSandbox(await mkdtemp(join(tmpdir(), 'gh-scaffold-')))
  }
  get path() {
    return this.dir
  }
  async writeFiles(files: SandboxFile[]) {
    for (const f of files) {
      const target = join(this.dir, f.path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, f.content)
    }
  }
  exec(command: string, options: ExecOptions): Promise<ExecResult> {
    return new Promise((resolve) => {
      // A clean environment: only network plumbing (proxy and certificate settings) is passed in, nothing else.
      const NETWORK_VARS = ['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy', 'NO_PROXY', 'no_proxy', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'CURL_CA_BUNDLE', 'REQUESTS_CA_BUNDLE', 'NPM_CONFIG_USERCONFIG', 'npm_config_https_proxy', 'npm_config_noproxy']
      const passed = Object.fromEntries(NETWORK_VARS.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])))
      const env = { ...passed, PATH: process.env.PATH ?? '', HOME: this.dir, CI: '1', npm_config_cache: join(this.dir, '.npm-cache') }
      const child = spawn('bash', ['-c', command], { cwd: join(this.dir, options.cwd ?? ''), env, detached: true })
      let stdout = ''
      let stderr = ''
      let timedOut = false
      child.stdout.on('data', (d) => (stdout += d))
      child.stderr.on('data', (d) => (stderr += d))
      const timer = setTimeout(() => {
        timedOut = true
        try {
          process.kill(-child.pid!, 'SIGKILL')
        } catch {
          /* already gone */
        }
      }, options.timeoutMs)
      child.on('close', (code) => {
        clearTimeout(timer)
        resolve({ exitCode: code ?? -1, stdout, stderr, timedOut })
      })
    })
  }
  async readFile(path: string) {
    try {
      return await readFile(join(this.dir, path), 'utf8')
    } catch {
      return null
    }
  }
  async previewUrl() {
    return null
  }
  async kill() {
    await rm(this.dir, { recursive: true, force: true })
  }
}
