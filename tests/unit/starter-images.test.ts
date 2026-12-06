import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = readFileSync('templates/base-app/src/lib/images.ts', 'utf8')
const pkg = JSON.parse(readFileSync('templates/base-app/package.json', 'utf8')) as { dependencies: Record<string, string> }
const entries = [...src.matchAll(/^\s{2}(\w+): \[(.*)\],$/gm)].map((m) => ({ category: m[1]!, ids: [...m[2]!.matchAll(/'(photo-[0-9a-z-]+)'/g)].map((x) => x[1]!) }))

describe('starter image catalog', () => {
  it('has the categories the prompt promises, each with several photos', () => {
    const wanted = ['cars', 'food', 'realestate', 'people', 'tech', 'business', 'fashion', 'health', 'travel', 'fitness', 'education', 'finance', 'music', 'nature', 'interior', 'shoes', 'culture', 'pets', 'logistics', 'flowers', 'jewelry']
    expect(entries.map((e) => e.category).sort()).toEqual(wanted.sort())
    for (const e of entries) expect(e.ids.length).toBeGreaterThanOrEqual(3)
  })
  it('lists no photo twice and only well-formed ids', () => {
    const all = entries.flatMap((e) => e.ids)
    expect(new Set(all).size).toBe(all.length)
    for (const id of all) expect(id).toMatch(/^photo-\d{10,}-[0-9a-f]{12}$/)
  })
  it('the categories named in the prompt are exactly the catalog categories', () => {
    const gen = readFileSync('src/server/ai/generate.ts', 'utf8')
    const named = /category one of ([a-z, ]+) \(pick/.exec(gen)?.[1]?.split(',').map((x) => x.trim()) ?? []
    expect(named.sort()).toEqual(entries.map((e) => e.category).sort())
    expect(src).toContain('export function photo(')
  })
})

describe('starter packages', () => {
  it('has lucide-react pinned to an exact version, next to react and the database client only', () => {
    expect(pkg.dependencies['lucide-react']).toMatch(/^\d+\.\d+\.\d+$/)
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['@supabase/supabase-js', 'lucide-react', 'react', 'react-dom'])
  })
  it('ships the Photo component with a failure fallback', () => {
    const photo = readFileSync('templates/base-app/src/components/Photo.tsx', 'utf8')
    expect(photo).toContain('onError')
    expect(photo).toContain("from 'lucide-react'")
  })
})

describe('starter building blocks', () => {
  const ui = readFileSync('templates/base-app/src/components/ui.tsx', 'utf8')
  it('ships filled buttons, an icon badge, bento cards, a container and sections with the agreed classes', () => {
    for (const name of ['Container', 'Button', 'ButtonLink', 'IconBadge', 'Card', 'Section']) expect(ui).toContain(`export function ${name}(`)
    expect(ui).toContain('px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold shadow-lg hover:opacity-90 active:scale-95 transition-all')
    expect(ui).toContain('w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4')
    expect(ui).toContain('rounded-2xl p-6 bg-[var(--surface)] border border-[var(--border)] shadow-sm hover:border-primary/40 transition-all')
    expect(ui).toContain('max-w-7xl px-4 sm:px-6 lg:px-8')
  })
  it('declares the primary colours the blocks use, so the build never fails on an unknown utility', () => {
    const css = readFileSync('templates/base-app/src/index.css.tpl', 'utf8')
    expect(css).toContain('@theme')
    expect(css).toContain('--color-primary:')
    expect(css).toContain('--color-primary-foreground:')
  })
  it('the starter page itself follows the pattern (two-column hero with a photo, filled button, cards with icons)', () => {
    const app = readFileSync('templates/base-app/src/App.tsx', 'utf8')
    expect(app).toContain('lg:grid-cols-2')
    expect(app).toContain('<Photo')
    expect(app).toContain('<Button ')
    expect(app).toContain('<IconBadge')
  })
})

describe('ready-made interaction blocks', () => {
  const ui = readFileSync('templates/base-app/src/components/ui.tsx', 'utf8')
  it('ui.tsx exports Modal, Tabs, Input, Textarea, Badge and Toast', () => {
    for (const n of ['Modal', 'Tabs', 'Input', 'Textarea', 'Badge', 'Toast']) expect(ui).toMatch(new RegExp(`export function ${n}\\b`))
  })
  it('the starter page uses Modal and Toast for real actions', () => {
    const app = readFileSync('templates/base-app/src/App.tsx', 'utf8')
    expect(app).toContain('<Modal')
    expect(app).toContain('<Toast')
  })
})

describe('theme switch in the starter', () => {
  it('ships ThemeToggle and an index.css with two palettes that each declare --mode', () => {
    const ui = readFileSync('templates/base-app/src/components/ui.tsx', 'utf8')
    const css = readFileSync('templates/base-app/src/index.css.tpl', 'utf8')
    expect(ui).toMatch(/export function ThemeToggle\b/)
    expect(css).toContain("--mode: dark")
    expect(css).toContain("--mode: light")
    expect(css).toContain(":root[data-theme='light']")
  })
})
