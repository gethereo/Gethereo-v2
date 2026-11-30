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
  return path === 'index.html' || path.startsWith('src/') || path.startsWith('public/')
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
