import { z } from 'zod'
import { LIMITS } from '../config/limits'
import { checkFileSet, checkPath } from '../sandbox/paths'
import type { SandboxFile } from '../sandbox/types'

/**
 * Model-written files are untrusted. They may only live under src/, public/ or be index.html,
 * must pass the path and size caps, and never touch config, scripts or the dependency list.
 */
export function isWritablePath(path: string): boolean {
  if (!checkPath(path).ok) return false
  return path === 'index.html' || path === 'supabase/schema.sql' || path.startsWith('src/') || path.startsWith('public/')
}

export const fileSchema = z.object({ path: z.string().min(1).max(LIMITS.output.maxPathLength), content: z.string().max(LIMITS.output.maxFileBytes) })
export const filesAnswerSchema = z.object({ files: z.array(fileSchema).min(1).max(LIMITS.output.maxFiles) })

export type FilesResult = { ok: true; files: SandboxFile[] } | { ok: false; reason: string }

/** Validates what the model returned and merges it over the current files. */
export function mergeFiles(base: SandboxFile[], answer: unknown): FilesResult {
  const parsed = filesAnswerSchema.safeParse(answer)
  if (!parsed.success) return { ok: false, reason: 'bad_shape' }
  const merged = new Map(base.map((f) => [f.path, f.content]))
  for (const f of parsed.data.files) {
    if (!isWritablePath(f.path)) return { ok: false, reason: `path_not_allowed:${f.path.slice(0, 60)}` }
    merged.set(f.path, f.content)
  }
  return finalize(merged)
}

/** Sorts, checks the file caps and the entry files. */
function finalize(merged: Map<string, string>): FilesResult {
  const files = [...merged.entries()].map(([path, content]) => ({ path, content })).sort((a, b) => a.path.localeCompare(b.path))
  const check = checkFileSet(files)
  if (!check.ok) return { ok: false, reason: check.reason }
  if (!merged.has('src/main.tsx') || !merged.has('src/App.tsx') || !merged.has('index.html')) return { ok: false, reason: 'missing_entry' }
  return { ok: true, files }
}

/** Files that differ between two sets (new or changed), for writing only what changed into a sandbox. */
export function changedFiles(before: SandboxFile[], after: SandboxFile[]): SandboxFile[] {
  const old = new Map(before.map((f) => [f.path, f.content]))
  return after.filter((f) => old.get(f.path) !== f.content)
}

/** Project files as text for a prompt, newest-relevant first, cut to the context budget. */
export function filesForPrompt(files: SandboxFile[], priority: string[] = []): string {
  const order = [...files].sort((a, b) => Number(priority.includes(b.path)) - Number(priority.includes(a.path)) || a.path.localeCompare(b.path))
  let used = 0
  const out: string[] = []
  for (const f of order) {
    if (!isWritablePath(f.path)) continue
    const block = `--- ${f.path}\n${f.content}\n`
    if (used + block.length > LIMITS.ai.maxContextChars) {
      out.push(`--- ${f.path}\n(omitted: too large for the context)\n`)
      continue
    }
    used += block.length
    out.push(block)
  }
  return out.join('\n')
}

/**
 * The files an edit request is about. A small change (a phone number, a title, a colour) touches one or two files, so
 * only those are shown in full and the rest is listed by path: a fraction of the tokens, and a much faster answer.
 * Files are ranked by how many words and numbers of the request they contain (and by their names); style words add the
 * stylesheet. With no match at all the main file and the data file are shown.
 */
export function editFiles(files: SandboxFile[], request: string, max = 3): SandboxFile[] {
  const words = [...new Set((request.toLocaleLowerCase('tr').match(/[\p{L}\p{N}][\p{L}\p{N}+().-]{3,}/gu) ?? []).map((w) => w.replace(/[().,-]+$/, '')))].filter((w) => w.length >= 4)
  const digits = (request.match(/\d[\d\s().-]{5,}\d/g) ?? []).map((d) => d.replace(/[^\d]/g, ''))
  const scored = files
    .filter((x) => isWritablePath(x.path) && !/\.(svg|png|jpe?g)$/i.test(x.path))
    .map((x) => {
      const text = x.content.toLocaleLowerCase('tr')
      const flat = x.content.replace(/[^\d]/g, '')
      let score = 0
      for (const w of words) if (text.includes(w) || x.path.toLocaleLowerCase().includes(w)) score++
      for (const d of digits) if (d.length >= 6 && flat.includes(d)) score += 3
      return { x, score }
    })
  const style = /ren[kg]|color|colour|tema|theme|font|yazı tipi|arka plan|background|gradyan|gradient/i.test(request)
  const picked = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, max).map((s) => s.x.path)
  const want = new Set(picked.length > 0 ? picked : ['src/App.tsx', 'src/lib/data.ts'])
  if (style) want.add('src/index.css')
  return files.filter((x) => want.has(x.path))
}

export const patchSchema = z.object({ path: z.string().min(1).max(LIMITS.output.maxPathLength), search: z.string().min(1).max(4_000), replace: z.string().max(8_000) })
export const editAnswerSchema = z
  .object({ files: z.array(fileSchema).max(LIMITS.output.maxFiles).optional(), patches: z.array(patchSchema).max(40).optional() })
  .refine((a) => (a.files?.length ?? 0) + (a.patches?.length ?? 0) > 0)

/**
 * Applies a model answer made of search-and-replace patches and/or whole files over the current files.
 * A patch must find its text exactly once, so a vague or stale patch is refused instead of guessing.
 * Returns `patch_failed:<path>` reasons so the caller can ask once for whole files instead.
 */
export function mergeEdit(base: SandboxFile[], answer: unknown, opts: { ignore?: readonly string[] } = {}): FilesResult {
  const parsed = editAnswerSchema.safeParse(answer)
  if (!parsed.success) return { ok: false, reason: `bad_shape (${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || 'answer'}:${i.code}`).join(', ')})` }
  const current = new Map(base.map((f) => [f.path, f.content]))
  // files the caller keeps as they are (a repair must not rewrite the entry files the report never mentions)
  const ignored = new Set(opts.ignore ?? [])
  parsed.data.patches = parsed.data.patches?.filter((p) => !ignored.has(p.path))
  parsed.data.files = parsed.data.files?.filter((f) => !ignored.has(f.path))
  for (const p of parsed.data.patches ?? []) {
    if (!isWritablePath(p.path)) return { ok: false, reason: `path_not_allowed:${p.path.slice(0, 60)}` }
    const text = current.get(p.path)
    if (text === undefined) return { ok: false, reason: `patch_failed:${p.path.slice(0, 60)}` }
    const first = text.indexOf(p.search)
    if (first === -1 || text.indexOf(p.search, first + 1) !== -1) return { ok: false, reason: `patch_failed:${p.path.slice(0, 60)}` }
    current.set(p.path, text.slice(0, first) + p.replace + text.slice(first + p.search.length))
  }
  for (const f of parsed.data.files ?? []) {
    if (!isWritablePath(f.path)) return { ok: false, reason: `path_not_allowed:${f.path.slice(0, 60)}` }
    current.set(f.path, f.content)
  }
  return finalize(current)
}

/** The entry files: when a report names no file, these are what a repair is shown. */
export const ENTRY_FILES = ['index.html', 'src/main.tsx', 'src/App.tsx', 'src/index.css'] as const

/** Paths of existing project files that a failure report names (compiler, linter and bundler reports all print paths). */
export function mentionedPaths(files: SandboxFile[], report: string): Set<string> {
  const known = new Set(files.map((f) => f.path))
  const mentioned = new Set<string>()
  for (const m of report.matchAll(/(?:^|[\s('"`=:\/])((?:src|public)\/[\w@./-]+\.[a-z0-9]+|index\.html)/gm)) {
    const path = m[1]!.replace(/[.,;:)]+$/, '')
    if (known.has(path)) mentioned.add(path)
  }
  return mentioned
}

/**
 * The files a repair needs: the ones a failure report names, plus the main file for context. Everything else is only
 * listed by path. When the report names no file at all, the repair is shown the ENTRY files (index.html, main, App,
 * styles), not the whole project: a message without a path is about how the page starts, not about some component.
 */
export function relevantFiles(files: SandboxFile[], report: string, always: string[] = ['src/App.tsx']): SandboxFile[] {
  const known = new Set(files.map((f) => f.path))
  const wanted = new Set<string>(always.filter((p) => known.has(p)))
  const mentioned = mentionedPaths(files, report)
  const add = mentioned.size > 0 ? mentioned : new Set(ENTRY_FILES.filter((p) => known.has(p)))
  for (const p of add) wanted.add(p)
  return files.filter((f) => wanted.has(f.path))
}

/**
 * The files that are COMPLETE in a cut-off {"files": [{"path": ..., "content": ...}, ...]} answer. The answer stops in
 * the middle of one file; everything before it is a finished file and is kept instead of thrown away.
 */
export function completeFilesFromPartial(text: string): SandboxFile[] {
  const start = text.indexOf('"files"')
  const open = start === -1 ? -1 : text.indexOf('[', start)
  if (open === -1) return []
  const out: SandboxFile[] = []
  let i = open + 1
  while (i < text.length) {
    while (i < text.length && /[\s,]/.test(text[i]!)) i++
    if (text[i] !== '{') break
    let depth = 0
    let inString = false
    let j = i
    for (; j < text.length; j++) {
      const ch = text[j]!
      if (inString) {
        if (ch === '\\') j++
        else if (ch === '"') inString = false
      } else if (ch === '"') inString = true
      else if (ch === '{') depth++
      else if (ch === '}' && --depth === 0) break
    }
    if (depth !== 0 || j >= text.length) break // the file that was being written when the answer was cut
    try {
      const o = JSON.parse(text.slice(i, j + 1)) as { path?: unknown; content?: unknown }
      if (typeof o.path === 'string' && typeof o.content === 'string' && isWritablePath(o.path)) out.push({ path: o.path, content: o.content })
    } catch {
      break
    }
    i = j + 1
  }
  return out
}
