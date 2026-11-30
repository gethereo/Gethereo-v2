import { CHECKS } from './checks'
import type { ExecResult, Sandbox, SandboxFile, SandboxProvider } from './types'
import { bundleProject, checkProject, issueReport } from '../preview/bundle'

/**
 * The default "sandbox": nothing remote. The build checks run inside our own server code, in milliseconds:
 *   install   -> nothing to install (the preview loads its libraries in the browser)
 *   typecheck -> syntax and import check of every file (types are NOT checked, see preview/bundle.ts)
 *   lint      -> nothing (lint rules run when the person builds the downloaded project)
 *   build     -> bundles the project into one page
 *   smoke     -> makes sure the page has its root
 * and the preview page is the bundle. Model-written code is never RUN on the server: it is only converted to text.
 * It runs later, in the viewer's browser, in an isolated frame (see lib/preview.ts).
 * The same Sandbox interface as a remote provider, so a stronger remote check can be switched back on (SANDBOX_PROVIDER=daytona).
 */
const COMMANDS = {
  install: CHECKS[0]!.command,
  typecheck: CHECKS[1]!.command,
  lint: CHECKS[2]!.command,
  build: CHECKS[3]!.command,
  smoke: CHECKS[4]!.command,
  pack: 'node scripts/pack-preview.mjs',
}

/** Marks a failure that is ours, not the project's: the model cannot repair it, so no repair is asked for. */
export const PLATFORM = '[platform]'

const ok = (stdout: string): ExecResult => ({ exitCode: 0, stdout, stderr: '', timedOut: false })
const fail = (stderr: string): ExecResult => ({ exitCode: 1, stdout: '', stderr, timedOut: false })

export class BrowserRuntimeSandbox implements Sandbox {
  private files = new Map<string, string>()
  private page: string | null = null
  constructor(readonly id: string, initial: SandboxFile[] = []) {
    for (const f of initial) this.files.set(f.path, f.content)
  }

  async writeFiles(files: SandboxFile[]) {
    for (const f of files) this.files.set(f.path, f.content)
    this.page = null
  }

  private list(): SandboxFile[] {
    return [...this.files.entries()].map(([path, content]) => ({ path, content }))
  }

  async exec(command: string): Promise<ExecResult> {
    switch (command) {
      case COMMANDS.install:
        return ok('nothing to install: the preview loads react, react-dom and lucide-react in the browser')
      case COMMANDS.typecheck: {
        const issues = checkProject(this.list())
        return issues.length === 0 ? ok('syntax and imports ok') : fail(issueReport(issues))
      }
      case COMMANDS.lint:
        return ok('lint rules run when you build the downloaded project')
      case COMMANDS.build: {
        const r = bundleProject(this.list())
        if (!r.ok) return fail(issueReport(r.issues))
        this.page = r.html
        return ok(`bundled ${r.modules} modules into one page (${Math.ceil(r.html.length / 1024)} KB)`)
      }
      case COMMANDS.smoke: {
        // each step may run in a new request, on a sandbox rebuilt from the stored files, so the page is made again when needed
        const r = this.page ? { ok: true as const, html: this.page } : bundleProject(this.list())
        if (!r.ok) return fail(issueReport(r.issues))
        this.page = r.html
        return r.html.includes('id="root"') ? ok('SMOKE OK') : fail(`${PLATFORM} the page has no root element`)
      }
      case COMMANDS.pack: {
        const r = this.page ? { ok: true as const, html: this.page } : bundleProject(this.list())
        if (!r.ok) return fail(issueReport(r.issues))
        this.files.set('dist/preview.html', r.html)
        return ok('PREVIEW OK')
      }
      default:
        return fail(`${PLATFORM} unknown command: ${command.slice(0, 80)}`)
    }
  }

  async readFile(path: string) {
    return this.files.get(path) ?? null
  }
  async previewUrl() {
    return null
  }
  async kill() {
    this.files.clear()
  }
}

let counter = 0
/** The provider used by default. A build runs over several requests, so connect() rebuilds the sandbox from the stored files. */
export const browserProvider: SandboxProvider = {
  name: 'browser',
  async create() {
    return new BrowserRuntimeSandbox(`browser-${Date.now().toString(36)}-${(counter++).toString(36)}`)
  },
  async connect(id, files) {
    return new BrowserRuntimeSandbox(id, files ?? [])
  },
  async destroy() {
    /* nothing remote exists */
  },
}
