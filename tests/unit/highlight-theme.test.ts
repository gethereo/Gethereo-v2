import { describe, expect, it } from 'vitest'
import { highlight, langOf } from '../../src/lib/highlight'
import { DEFAULT_THEME, THEMES, isTheme, nextTheme, themeAttribute } from '../../src/lib/theme'

const kinds = (line: ReturnType<typeof highlight>[number]) => line.map((t) => `${t.kind}:${t.text}`)
const joined = (code: string, lang: Parameters<typeof highlight>[1]) => highlight(code, lang).map((l) => l.map((t) => t.text).join('')).join('\n')

describe('syntax colouring', () => {
  it('knows the language from the file name', () => {
    expect(langOf('src/App.tsx')).toBe('ts')
    expect(langOf('a/b.css')).toBe('css')
    expect(langOf('index.html')).toBe('html')
    expect(langOf('package.json')).toBe('json')
    expect(langOf('README')).toBe('plain')
  })
  it('colours keywords, strings, numbers, comments and tags', () => {
    const [line] = highlight("import { useState } from 'react' // hooks", 'ts')
    expect(kinds(line!)).toContain('keyword:import')
    expect(kinds(line!)).toContain("string:'react'")
    expect(kinds(line!)).toContain('comment:// hooks')
    const [n] = highlight('const x = 42', 'ts')
    expect(kinds(n!)).toContain('number:42')
    const [t] = highlight('<PriceList className="a" />', 'ts')
    expect(kinds(t!)).toContain('tag:PriceList')
    expect(kinds(t!)).toContain('string:"a"')
    const [close] = highlight('</main>', 'ts')
    expect(kinds(close!)).toEqual(['punct:</', 'tag:main', 'punct:>'])
  })
  it('does not colour words inside identifiers or strings as keywords', () => {
    const [a] = highlight('const important = "import me"', 'ts')
    expect(a!.some((t) => t.kind === 'plain' && t.text.includes('important'))).toBe(true)
    expect(a!.filter((t) => t.kind === 'keyword').map((t) => t.text)).toEqual(['const'])
    expect(kinds(a!)).toContain('string:"import me"')
  })
  it('block comments can span lines', () => {
    const lines = highlight('/* one\ntwo */ const a = 1', 'ts')
    expect(lines[0]!.every((t) => t.kind === 'comment')).toBe(true)
    expect(kinds(lines[1]!)[0]).toBe('comment:two */')
    expect(kinds(lines[1]!)).toContain('keyword:const')
  })
  it('handles css and html comments and at-rules', () => {
    expect(kinds(highlight('@import "x";', 'css')[0]!)).toContain('keyword:@import')
    expect(highlight('<!-- hi -->', 'html')[0]!.every((t) => t.kind === 'comment')).toBe(true)
  })
  it('never loses or changes a character, even on strange input', () => {
    const samples = ['', 'const s = "unterminated', "it's `a ${b}` 'x\\'y'", '<<<>>> /* */ */ /*', '\t  spaces\t', 'ü ğ ş 😀 "ü"', 'a'.repeat(5000)]
    for (const lang of ['ts', 'css', 'html', 'json', 'plain'] as const) for (const code of samples) expect(joined(code, lang)).toBe(code)
  })
})

describe('theme helpers', () => {
  it('starts dark and cycles dark, light, system and back', () => {
    expect(DEFAULT_THEME).toBe('dark')
    expect(nextTheme('dark')).toBe('light')
    expect(nextTheme('light')).toBe('system')
    expect(nextTheme('system')).toBe('dark')
  })
  it('only accepts known themes and always writes the attribute', () => {
    for (const t of THEMES) {
      expect(isTheme(t)).toBe(true)
      expect(themeAttribute(t)).toBe(t)
    }
    expect(isTheme('blue')).toBe(false)
    expect(isTheme(undefined)).toBe(false)
  })
})
