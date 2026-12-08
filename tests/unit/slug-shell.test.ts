import { describe, expect, it } from 'vitest'
import { RESERVED_SLUGS, SLUG_PATTERN, checkSlug, sitePath, suggestSlug } from '../../src/lib/slug'
import { buildSiteShell, siteShellHeaders } from '../../src/lib/site-shell'
import { readFileSync } from 'node:fs'

describe('checkSlug', () => {
  it('accepts clean addresses and cleans case and spaces', () => {
    expect(checkSlug('arac-kiralama')).toEqual({ ok: true, slug: 'arac-kiralama' })
    expect(checkSlug('  Ahmet  ')).toEqual({ ok: true, slug: 'ahmet' })
    expect(checkSlug('a1b')).toEqual({ ok: true, slug: 'a1b' })
  })
  it('refuses short, long, odd and reserved names', () => {
    expect(checkSlug('ab')).toEqual({ ok: false, code: 'too_short' })
    expect(checkSlug('x'.repeat(31))).toEqual({ ok: false, code: 'too_long' })
    for (const s of ['-abc', 'abc-', 'a--b', 'a b c', 'a/b', 'a.b', 'ünlü', 'a_b']) expect(checkSlug(s)).toEqual({ ok: false, code: 'bad_chars' })
    for (const s of RESERVED_SLUGS) expect(checkSlug(s)).toEqual({ ok: false, code: 'reserved' })
  })
  it('matches the rules written into the database migration', () => {
    const sql = readFileSync('supabase/migrations/0010_sites.sql', 'utf8')
    for (const r of RESERVED_SLUGS) expect(sql).toContain(`'${r}'`)
    expect(sql).toContain(SLUG_PATTERN.source)
  })
})

describe('suggestSlug', () => {
  it('turns a project name into a valid address', () => {
    expect(suggestSlug('Araç kiralama firması için mobil uygulama')).toBe('arac-kiralama-firmasi-icin')
    expect(suggestSlug('Selam')).toBe('selam')
  })
  it('always returns something that passes the rules', () => {
    for (const n of ['', '!!', 'ab', 'Admin', 'WWW', '日本語', 'x'.repeat(200), '---', 'a b']) expect(checkSlug(suggestSlug(n)).ok).toBe(true)
  })
  it('builds the public path', () => expect(sitePath('ahmet')).toBe('/s/ahmet'))
})

describe('site shell', () => {
  const html = buildSiteShell({ title: 'My <b>"site"</b> & co', appSrc: '/site-frame/ahmet', badge: 'Built with Gethereo', lang: 'en' })
  it('escapes everything that comes from a person', () => {
    expect(html).not.toContain('<b>')
    expect(html).toContain('My &lt;b&gt;&quot;site&quot;&lt;/b&gt; &amp; co')
  })
  it('puts the site in a sandboxed frame without same-origin, and the badge in its own strip below it', () => {
    expect(html).toContain('sandbox="allow-scripts allow-forms allow-popups allow-modals"')
    expect(html).not.toContain('allow-same-origin')
    expect(html.indexOf('<iframe')).toBeLessThan(html.indexOf('<footer>'))
    expect(html).not.toMatch(/position:\s*(fixed|absolute)/)
  })
  it('runs no script of its own and only allows its own frame', () => {
    expect(html).not.toContain('<script')
    const csp = siteShellHeaders()['content-security-policy']
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("frame-src 'self'")
    expect(csp).not.toContain('script-src')
  })
})

describe('restore version migration', () => {
  it('is server only and copies into a new version instead of rewriting history', () => {
    const sql = readFileSync('supabase/migrations/0011_restore_version.sql', 'utf8')
    expect(sql).toContain('security definer')
    expect(sql).toContain('revoke all on function public.server_restore_version')
    expect(sql).toContain('to service_role')
    expect(sql).toMatch(/insert into public\.versions/)
    expect(sql).toContain('user_id = p_user')
  })
})

describe('installable app files', () => {
  it('has a manifest that opens standalone with the dark theme colour and real icons', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { display: string; name: string; theme_color: string; icons: { src: string; purpose: string }[] }
    expect(m.display).toBe('standalone')
    expect(m.name).toBe('Gethereo')
    expect(m.theme_color).toBe('#0D0719')
    for (const i of m.icons) expect(readFileSync(`public${i.src}`).length).toBeGreaterThan(1000)
    expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true)
    expect(readFileSync('public/apple-touch-icon.png').length).toBeGreaterThan(1000)
  })
})
