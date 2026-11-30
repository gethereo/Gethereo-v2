import { LIMITS } from '../config/limits'
import type { SandboxFile } from './types'

export type FileCheck = { ok: true } | { ok: false; reason: string }

/** Safe relative path: no absolute paths, no "..", no hidden control tricks, no secrets files. */
export function checkPath(path: string): FileCheck {
  if (!path || path.length > LIMITS.output.maxPathLength) return { ok: false, reason: 'path_length' }
  if (path.startsWith('/') || path.startsWith('\\') || /^[A-Za-z]:/.test(path)) return { ok: false, reason: 'absolute_path' }
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return { ok: false, reason: 'bad_characters' }
  const parts = path.split('/')
  if (parts.some((p) => p === '' || p === '.' || p === '..')) return { ok: false, reason: 'path_traversal' }
  if (parts.some((p) => p === '.git' || p === 'node_modules')) return { ok: false, reason: 'forbidden_dir' }
  const base = parts[parts.length - 1] ?? ''
  if (/^\.env($|\.)/.test(base) && base !== '.env.example') return { ok: false, reason: 'env_file' }
  return { ok: true }
}

/** Enforces file count and size caps (fail closed). */
export function checkFileSet(files: SandboxFile[]): FileCheck {
  if (files.length === 0) return { ok: false, reason: 'no_files' }
  if (files.length > LIMITS.output.maxFiles) return { ok: false, reason: 'too_many_files' }
  const seen = new Set<string>()
  let total = 0
  const enc = new TextEncoder()
  for (const f of files) {
    const p = checkPath(f.path)
    if (!p.ok) return p
    if (seen.has(f.path)) return { ok: false, reason: 'duplicate_path' }
    seen.add(f.path)
    const size = enc.encode(f.content).length
    if (size > LIMITS.output.maxFileBytes) return { ok: false, reason: 'file_too_large' }
    total += size
    if (total > LIMITS.output.maxTotalBytes) return { ok: false, reason: 'output_too_large' }
  }
  return { ok: true }
}
