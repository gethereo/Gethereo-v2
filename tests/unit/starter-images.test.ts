import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = readFileSync('templates/base-app/src/lib/images.ts', 'utf8')
const pkg = JSON.parse(readFileSync('templates/base-app/package.json', 'utf8')) as { dependencies: Record<string, string> }
const entries = [...src.matchAll(/^\s{2}(\w+): \[(.*)\],$/gm)].map((m) => ({ category: m[1]!, ids: [...m[2]!.matchAll(/'(photo-[0-9a-z-]+)'/g)].map((x) => x[1]!) }))

describe('starter image catalog', () => {
  it('has the categories the prompt promises, each with several photos', () => {
    const wanted = ['cars', 'food', 'realestate', 'people', 'tech', 'business', 'fashion', 'health', 'travel', 'fitness', 'education', 'finance', 'music', 'nature', 'interior']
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
