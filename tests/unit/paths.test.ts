import { describe, expect, it } from 'vitest'
import { LIMITS } from '../../src/server/config/limits'
import { checkFileSet, checkPath } from '../../src/server/sandbox/paths'

describe('checkPath', () => {
  it.each(['src/App.tsx', 'package.json', '.gitignore', '.env.example', 'a/b/c.ts'])('allows %s', (p) => {
    expect(checkPath(p).ok).toBe(true)
  })
  it.each([
    ['../etc/passwd', 'path_traversal'],
    ['a/../../b', 'path_traversal'],
    ['/etc/passwd', 'absolute_path'],
    ['C:/x', 'absolute_path'],
    ['a\\b', 'bad_characters'],
    ['a//b', 'path_traversal'],
    ['.env', 'env_file'],
    ['config/.env.local', 'env_file'],
    ['.git/config', 'forbidden_dir'],
    ['node_modules/x/index.js', 'forbidden_dir'],
    ['', 'path_length'],
    ['a'.repeat(LIMITS.output.maxPathLength + 1), 'path_length'],
  ])('rejects %s', (p, reason) => {
    expect(checkPath(p)).toEqual({ ok: false, reason })
  })
})

describe('checkFileSet', () => {
  it('accepts a normal set', () => {
    expect(checkFileSet([{ path: 'a.ts', content: 'x' }]).ok).toBe(true)
  })
  it('rejects empty, duplicate, too many, too big', () => {
    expect(checkFileSet([])).toEqual({ ok: false, reason: 'no_files' })
    expect(checkFileSet([{ path: 'a', content: '' }, { path: 'a', content: '' }])).toEqual({ ok: false, reason: 'duplicate_path' })
    const many = Array.from({ length: LIMITS.output.maxFiles + 1 }, (_, i) => ({ path: `f${i}.ts`, content: '' }))
    expect(checkFileSet(many)).toEqual({ ok: false, reason: 'too_many_files' })
    expect(checkFileSet([{ path: 'big.ts', content: 'x'.repeat(LIMITS.output.maxFileBytes + 1) }])).toEqual({ ok: false, reason: 'file_too_large' })
  })
  it('rejects when the total is too big', () => {
    const n = Math.ceil(LIMITS.output.maxTotalBytes / LIMITS.output.maxFileBytes) + 1
    const files = Array.from({ length: n }, (_, i) => ({ path: `f${i}.ts`, content: 'x'.repeat(LIMITS.output.maxFileBytes) }))
    expect(checkFileSet(files)).toEqual({ ok: false, reason: 'output_too_large' })
  })
  it('counts bytes, not characters', () => {
    const files = [{ path: 'u.ts', content: 'ü'.repeat(LIMITS.output.maxFileBytes / 2 + 1) }]
    expect(checkFileSet(files)).toEqual({ ok: false, reason: 'file_too_large' })
  })
})
