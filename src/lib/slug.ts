/**
 * Short addresses for published sites. The same rules are enforced again by the database (supabase/migrations/0010_sites.sql),
 * so a made-up request cannot get around them.
 */
export const RESERVED_SLUGS = ['www', 'api', 'app', 'admin', 'beta', 'mail', 'static', 'assets', 'cdn', 'docs', 'help', 'blog', 'status', 'login', 'signup', 'support', 'gethereo', 'preview', 'projects', 'pricing', 'credits'] as const
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/

export type SlugCheck = { ok: true; slug: string } | { ok: false; code: 'too_short' | 'too_long' | 'bad_chars' | 'reserved' }

/** Cleans what a person typed and checks the rules. Does not know about other people's sites (the server checks that). */
export function checkSlug(input: string): SlugCheck {
  const slug = input.trim().toLowerCase()
  if (slug.length < 3) return { ok: false, code: 'too_short' }
  if (slug.length > 30) return { ok: false, code: 'too_long' }
  if (!SLUG_PATTERN.test(slug) || slug.includes('--')) return { ok: false, code: 'bad_chars' }
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) return { ok: false, code: 'reserved' }
  return { ok: true, slug }
}

/** A good first guess for the address, from the project name. Always passes checkSlug. */
export function suggestSlug(projectName: string): string {
  let s = projectName.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  s = s.split('-').filter(Boolean).slice(0, 4).join('-').slice(0, 30).replace(/-+$/g, '')
  if (s.length < 3) s = `${s || 'my'}-site`.slice(0, 30)
  const r = checkSlug(s)
  return r.ok ? r.slug : `${s.slice(0, 24).replace(/-+$/g, '')}-site`
}

/** Where a published site lives, relative to our own address. */
export const sitePath = (slug: string) => `/s/${slug}`
