import { transform } from 'sucrase'
import { LUCIDE_NAMES } from './lucide-names'

/**
 * Turns the project's files into ONE page that runs in the browser, with no server and no package install:
 *  - every .ts/.tsx/.js/.jsx file is converted to plain JavaScript (types and JSX removed), which also finds syntax errors;
 *  - imports between files are resolved and checked (missing files, missing default or named exports, invented icons);
 *  - react, react-dom, lucide-react and the Supabase client come from esm.sh (pinned versions), Tailwind from its
 *    browser build, so nothing is installed or compiled on a server.
 * The files themselves stay a normal Vite project on disk (zip, GitHub): this is only how the PREVIEW runs.
 * What it does NOT check: TypeScript types and lint rules. Those run when the person builds the downloaded project.
 */
export type BundleFile = { path: string; content: string }
export type BundleIssue = { path: string; message: string }
export type BundleResult = { ok: true; html: string; modules: number } | { ok: false; issues: BundleIssue[] }

/** Pinned like the starter's package.json (a test keeps them equal). */
export const VERSIONS = { react: '19.3.1', 'react-dom': '19.3.1', 'lucide-react': '1.84.0', '@supabase/supabase-js': '2.119.2', tailwind: '4.3.5' } as const
export const EXTERNAL_URLS: Record<string, string> = {
  react: `https://esm.sh/react@${VERSIONS.react}`,
  'react/jsx-runtime': `https://esm.sh/react@${VERSIONS.react}/jsx-runtime`,
  'react-dom': `https://esm.sh/react-dom@${VERSIONS['react-dom']}?deps=react@${VERSIONS.react}`,
  'react-dom/client': `https://esm.sh/react-dom@${VERSIONS['react-dom']}/client?deps=react@${VERSIONS.react}`,
  'lucide-react': `https://esm.sh/lucide-react@${VERSIONS['lucide-react']}?deps=react@${VERSIONS.react}`,
  '@supabase/supabase-js': `https://esm.sh/@supabase/supabase-js@${VERSIONS['@supabase/supabase-js']}`,
}
export const TAILWIND_URL = `https://cdn.jsdelivr.net/npm/@tailwindcss/browser@${VERSIONS.tailwind}`
export const PREVIEW_SCRIPT_HOSTS = ['https://esm.sh', 'https://cdn.jsdelivr.net'] as const

const CODE = /\.(tsx?|jsx?)$/
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx']
const INDEXES = ['/index.ts', '/index.tsx', '/index.js', '/index.jsx']

const norm = (p: string) => {
  const out: string[] = []
  for (const part of p.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}
const dirOf = (p: string) => p.split('/').slice(0, -1).join('/')

function resolveRelative(from: string, spec: string, known: Set<string>): string | null {
  const base = norm(`${dirOf(from)}/${spec}`)
  for (const e of EXTENSIONS) if (known.has(base + e)) return base + e
  for (const i of INDEXES) if (known.has(base + i)) return base + i
  return null
}

type ExportInfo = { names: Set<string>; hasDefault: boolean; star: boolean }
function exportsOf(src: string): ExportInfo {
  const names = new Set<string>()
  for (const m of src.matchAll(/\bexport\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|abstract\s+class|enum|type|interface)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]!)
  let hasDefault = /\bexport\s+default\b/.test(src)
  for (const m of src.matchAll(/\bexport\s*(?:type\s*)?\{([^}]*)\}/g)) {
    for (const part of m[1]!.split(',')) {
      const bits = part.trim().split(/\s+as\s+/)
      const exported = (bits[1] ?? bits[0] ?? '').trim().replace(/^type\s+/, '')
      if (exported === 'default') hasDefault = true
      else if (exported) names.add(exported)
    }
  }
  return { names, hasDefault, star: /\bexport\s*\*/.test(src) }
}

type ImportClause = { source: string; defaultName: string | null; named: string[] }
/** Value imports of a file (type-only imports are skipped, they leave no trace at run time). */
function importsOf(src: string): ImportClause[] {
  const out: ImportClause[] = []
  for (const m of src.matchAll(/\bimport\s+(?!type\b)([^'";]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
    let clause = m[1]!.trim()
    let named: string[] = []
    const brace = /\{([^}]*)\}/.exec(clause)
    if (brace) {
      named = brace[1]!.split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('type ')).map((x) => x.split(/\s+as\s+/)[0]!.trim())
      clause = clause.replace(brace[0], '')
    }
    const defaultName = clause.replace(/,/g, '').trim()
    out.push({ source: m[2]!, defaultName: defaultName && !defaultName.startsWith('*') ? defaultName : null, named })
  }
  return out
}

const safeScript = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
const safeStyle = (s: string) => s.replace(/<\/(style)/gi, '<\\/$1')

function describe(err: unknown): string {
  const m = err instanceof Error ? err.message : 'unknown error'
  return m.replace(/\s+/g, ' ').slice(0, 240)
}

/**
 * Names the code uses but never imports or declares. In the converted JavaScript an import is always written as
 * module.name, so a BARE hook call (useState(...)) or component (jsx(Card, ...)) is either declared in the file or missing.
 * Covers the most common slip of a model, a forgotten import, which only shows as a crash when the page opens.
 */
export function undefinedNames(js: string, known: Iterable<string> = []): string[] {
  const HOOK = (name: string) => new RegExp(`(?<!function\\s+)(?<![.\\w$])${name}\\s*\\(`, 'g')
  const TAG = (name: string) => new RegExp(`\\bjsxs?\\.call\\(void 0,\\s*${name}\\s*,`, 'g')
  const used = new Map<string, 'hook' | 'component'>()
  for (const m of js.matchAll(/(?<!function\s+)(?<![.\w$])(use[A-Z][\w$]*)\s*\(/g)) used.set(m[1]!, 'hook')
  for (const m of js.matchAll(/\bjsxs?\.call\(void 0,\s*([A-Z][\w$]*)\s*,/g)) used.set(m[1]!, 'component')
  // functions the project itself exports (for example photo from src/lib/images.ts): a bare call means the import is missing
  for (const name of known) if (!used.has(name) && new RegExp(`(?<!function\\s+)(?<![.\\w$])${name}\\s*\\(`).test(js)) used.set(name, 'hook')
  const missing: string[] = []
  for (const [name, kind] of used) {
    const rest = js.replace(kind === 'hook' ? HOOK(name) : TAG(name), ' ')
    const declared = new RegExp(`(?:\\b(?:const|let|var|function\\*?|class)\\s+${name}\\b)|(?:[{,(\\[]\\s*(?:[\\w$]+\\s*:\\s*)?${name}\\s*(?:[,})\\]=]|=>))|(?:\\b${name}\\s*=>)`).test(rest)
    if (!declared) missing.push(name)
  }
  return missing
}

/** End index of a JSX opening tag that starts at `from` (its `<`), skipping braces and quotes. */
function tagEnd(src: string, from: number): number {
  let depth = 0
  let quote = ''
  for (let i = from; i < src.length && i < from + 2_000; i++) {
    const ch = src[i]!
    if (quote) { if (ch === quote && src[i - 1] !== '\\') quote = ''; continue }
    if (depth > 0 && (ch === '"' || ch === "'" || ch === '`')) { quote = ch; continue }
    if (ch === '{') depth++
    else if (ch === '}') depth--
    else if (ch === '>' && depth === 0 && src[i - 1] !== '=') return i
  }
  return -1
}

/**
 * Fake or dead controls, the usual sign of a page that only looks finished: console.log as an action, an empty
 * handler, a TODO, a button without any action. Found in the source text, reported like a compiler error so the repair fixes it.
 */
export function deadControls(src: string): string[] {
  const out: string[] = []
  if (/\bconsole\.(log|info|debug)\s*\(/.test(src)) out.push('console.log is not an action: the control must really do something (open a modal, change state, filter, add, show a toast)')
  if (/\bon[A-Z]\w*\s*=\s*\{\s*(?:async\s*)?\(\s*[\w\s,:]*\)\s*=>\s*\{\s*\}\s*\}/.test(src)) out.push('empty event handler (() => {}): give it a real action')
  if (/(?:\/\/|\/\*|\{\/\*)\s*TODO\b|\bTODO:/.test(src)) out.push('TODO left in the code: finish the feature')
  if (/\bhref\s*=\s*(?:\{\s*)?["'`](?:#|javascript:[^"'`]*)?["'`]/.test(src)) out.push('dead link (href is empty, "#" or javascript:): every link must go somewhere real or open a modal, a tab or a section')
  // A button without any action is only reported when it is the rule rather than the exception: one or two plain
  // call-to-action buttons never fail a build, a page full of them does.
  if (!/<form\b/.test(src)) {
    let dead = 0
    let total = 0
    for (const m of src.matchAll(/<(?:button|Button)(?=[\s>/])/g)) {
      const end = tagEnd(src, m.index!)
      const tag = end > 0 ? src.slice(m.index!, end) : ''
      if (!tag) continue
      total++
      if (!/\bon[A-Z]\w*\s*=|\.\.\.|\bdisabled\b|\btype\s*=\s*["']submit|\bhref\s*=|\basChild\b/.test(tag)) dead++
    }
    if (dead >= 3 || (dead > 0 && dead * 2 > total)) out.push(`${dead} of ${total} buttons have no onClick: give each a real action (state change, modal, tab, filter, toast)`)
  }
  return out
}

/** Syntax and import problems of the project, without building the page. */
export function checkProject(files: BundleFile[]): BundleIssue[] {
  const r = bundleProject(files, { onlyCheck: true })
  return r.ok ? [] : r.issues
}

export function bundleProject(files: BundleFile[], opts: { title?: string; onlyCheck?: boolean } = {}): BundleResult {
  const issues: BundleIssue[] = []
  const known = new Set(files.map((f) => f.path))
  const sources = files.filter((f) => CODE.test(f.path) && (f.path.startsWith('src/') || f.path === 'index.tsx'))
  if (!known.has('src/main.tsx')) return { ok: false, issues: [{ path: 'src/main.tsx', message: 'The entry file src/main.tsx is missing' }] }

  const exportsByPath = new Map<string, ExportInfo>()
  for (const f of sources) exportsByPath.set(f.path, exportsOf(f.content))

  const projectFunctions = new Set<string>()
  const exporterOf = new Map<string, string>()
  for (const [path, info] of exportsByPath) for (const n of info.names) if (/^[a-z][\w$]{2,}$/.test(n) && !/^use[A-Z]/.test(n) && !exporterOf.has(n)) { projectFunctions.add(n); exporterOf.set(n, path) }

  const modules = new Map<string, string>()
  const externalsOf = new Map<string, Set<string>>()
  const deps: Record<string, Record<string, string>> = {}

  for (const f of sources) {
    // import.meta.env does not exist in a plain script: the preview has an empty environment
    const code0 = f.content.replace(/import\.meta\.env/g, '__ENV__')
    let js: string
    try {
      js = transform(code0, { transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic', production: true, filePath: f.path }).code
    } catch (err) {
      issues.push({ path: f.path, message: describe(err) })
      continue
    }
    // 1. where does every import go?
    deps[f.path] = {}
    const ext = new Set<string>()
    externalsOf.set(f.path, ext)
    for (const m of js.matchAll(/require\((['"])([^'"]+)\1\)/g)) {
      const spec = m[2]!
      if (spec.startsWith('.')) {
        const target = resolveRelative(f.path, spec, known)
        if (!target) issues.push({ path: f.path, message: `Cannot find module '${spec}'` })
        else deps[f.path]![spec] = target
      } else if (spec in EXTERNAL_URLS) {
        ext.add(spec)
      } else if (spec !== 'react/jsx-dev-runtime') {
        issues.push({ path: f.path, message: `The package '${spec}' is not available (use react, react-dom, lucide-react or @supabase/supabase-js)` })
      }
    }
    for (const name of undefinedNames(js, projectFunctions)) {
      issues.push({ path: f.path, message: `Cannot find name '${name}'${LUCIDE_NAMES.has(name) ? " (import it from 'lucide-react')" : projectFunctions.has(name) ? ` (import it from '${exporterOf.get(name)}')` : /^use(State|Effect|Memo|Callback|Ref|Context|Reducer|Id|LayoutEffect)$/.test(name) ? " (import it from 'react')" : ''}` })
    }
    if (f.path !== 'src/components/ui.tsx') for (const message of deadControls(f.content)) issues.push({ path: f.path, message })
    // 2. do the imported names exist?
    for (const imp of importsOf(f.content)) {
      if (imp.source === 'lucide-react') {
        for (const n of imp.named) if (!LUCIDE_NAMES.has(n)) issues.push({ path: f.path, message: `lucide-react has no icon named '${n}'` })
        continue
      }
      if (!imp.source.startsWith('.')) continue
      const target = resolveRelative(f.path, imp.source, known)
      const info = target ? exportsByPath.get(target) : undefined
      if (!target || !info || info.star) continue
      if (imp.defaultName && !info.hasDefault) issues.push({ path: f.path, message: `Module '${imp.source}' has no default export` })
      for (const n of imp.named) if (!info.names.has(n)) issues.push({ path: f.path, message: `Module '${imp.source}' has no exported member '${n}'` })
    }
    modules.set(f.path, `function(module,exports,require){${safeScript(js)}\n}`)
  }
  // a link to #section needs that section: the id (or the name as a quoted string) must exist somewhere in the project
  const allSource = sources.map((f) => f.content).join('\n')
  for (const f of sources) {
    for (const m of f.content.matchAll(/\bhref\s*=\s*(?:\{\s*)?["'`]#([A-Za-z][\w-]*)["'`]/g)) {
      const id = m[1]!
      if (!new RegExp(`["'\`]${id}["'\`]`).test(allSource)) issues.push({ path: f.path, message: `The link #${id} points to nothing: add id="${id}" to a section or change the link` })
    }
  }
  if (issues.length > 0) {
    const seen = new Set<string>()
    const unique = issues.filter((i) => !seen.has(`${i.path}|${i.message}`) && !!seen.add(`${i.path}|${i.message}`))
    return { ok: false, issues: unique.slice(0, 40) }
  }
  if (opts.onlyCheck) return { ok: true, html: '', modules: modules.size }

  // Only what the entry file really reaches goes into the page (and only its libraries are loaded).
  const reachable = new Set<string>()
  const queue = ['src/main.tsx']
  while (queue.length > 0) {
    const p = queue.pop()!
    if (reachable.has(p) || !modules.has(p)) continue
    reachable.add(p)
    for (const target of Object.values(deps[p] ?? {})) queue.push(target)
  }
  const used = new Set<string>(['react', 'react/jsx-runtime', 'react-dom/client'])
  for (const p of reachable) for (const e of externalsOf.get(p) ?? []) used.add(e)

  const css = files
    .filter((f) => f.path.endsWith('.css'))
    .map((f) => f.content.replace(/@import\s+['"]tailwindcss['"]\s*;?/g, ''))
    .join('\n')
  const externals = [...used]
  const loader = `
const __ext={};
await Promise.all(${JSON.stringify(externals.map((s) => [s, EXTERNAL_URLS[s]]))}.map(async ([s,u])=>{__ext[s]=await import(u)}));
const __mods={${[...reachable].map((p) => `${JSON.stringify(p)}:${modules.get(p)}`).join(',')}};
const __deps=${JSON.stringify(Object.fromEntries([...reachable].map((p) => [p, deps[p]])))};
const __cache={};
function __load(p){
  if(p.endsWith('.css'))return {};
  if(__cache[p])return __cache[p].exports;
  const m={exports:{}};__cache[p]=m;
  __mods[p](m,m.exports,function(s){return s in __ext?__ext[s]:__load(__deps[p][s])});
  return m.exports;
}
globalThis.__ENV__={};
__load('src/main.tsx');`
  const overlay = `window.addEventListener('error',function(e){gh(e.message)});window.addEventListener('unhandledrejection',function(e){gh(String(e.reason&&e.reason.message||e.reason))});function gh(m){m=String(m);if(globalThis.__GH_PUBLIC__||/SecurityError|origin|cross-origin|Blocked a frame|sandboxed|localStorage|sessionStorage|Script error/i.test(m))return;var d=document.getElementById('gh-error')||document.body.appendChild(Object.assign(document.createElement('pre'),{id:'gh-error'}));d.style.cssText='position:fixed;inset:auto 0 0 0;margin:0;padding:12px;background:#2a0f14;color:#ffb4bd;font:12px/1.4 ui-monospace,monospace;white-space:pre-wrap;z-index:99999';d.textContent='Preview error: '+m}`
  const title = (opts.title ?? 'Preview').replace(/[<>&"]/g, '')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<script src="${TAILWIND_URL}"></script>
<style type="text/tailwindcss">${safeStyle(css)}</style>
</head><body><div id="root"></div>
<script>${overlay}</script>
<script type="module">${loader}</script>
</body></html>`
  return { ok: true, html, modules: reachable.size }
}

/** A printable report of the issues, in the same spirit as a compiler's output (the repair prompt reads it). */
export function issueReport(issues: BundleIssue[]): string {
  return issues.map((i) => `${i.path}: error: ${i.message}`).join('\n')
}
