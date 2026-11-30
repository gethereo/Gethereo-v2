import { describe, expect, it } from 'vitest'
import { getScaffoldFiles } from '../../src/server/templates/scaffold'

describe('starter project files', () => {
  const files = getScaffoldFiles('Demo Shop')
  const get = (p: string) => files.find((f) => f.path === p)?.content ?? ''

  it('has no empty files (an empty stylesheet once went unnoticed)', () => {
    for (const f of files) expect(f.content.length, `${f.path} is empty`).toBeGreaterThan(0)
  })
  it('the stylesheet really loads Tailwind', () => {
    expect(get('src/index.css')).toContain("@import 'tailwindcss'")
  })
  it('ships the entry files, the checks scripts and the preview packer', () => {
    for (const p of ['index.html', 'src/main.tsx', 'src/App.tsx', 'package.json', 'scripts/smoke.mjs', 'scripts/pack-preview.mjs', 'vite.config.ts', '.gitignore', '.env.example']) expect(get(p).length, p).toBeGreaterThan(0)
  })
  it('no template file name leaks into the project', () => {
    expect(files.some((f) => f.path.endsWith('.tpl'))).toBe(false)
  })
  it('names the project in package.json', () => {
    expect(get('package.json')).toContain('"name": "demo-shop"')
  })
})
