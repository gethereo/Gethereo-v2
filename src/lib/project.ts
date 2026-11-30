/** Short project name taken from the first line of the idea. */
export function nameFromIdea(idea: string): string {
  const first = idea.trim().split(/\r?\n/)[0] ?? ''
  const cleaned = first.replace(/\s+/g, ' ').trim()
  return (cleaned.length > 60 ? cleaned.slice(0, 57).trimEnd() + '…' : cleaned) || 'Untitled'
}

/** Case-insensitive search in a project's name and idea. An empty query keeps everything. */
export function filterProjects<T extends { name: string; idea: string }>(projects: T[], query: string, locale = 'en'): T[] {
  const q = query.trim().toLocaleLowerCase(locale)
  if (!q) return projects
  return projects.filter((p) => `${p.name}\n${p.idea}`.toLocaleLowerCase(locale).includes(q))
}

export type ProjectFilter = 'all' | 'built' | 'draft'

/** "Built" = the project has at least one saved version. Nothing is called "live" because nothing is published yet. */
export function filterByStatus<T extends { current_version_id: string | null }>(projects: T[], filter: ProjectFilter): T[] {
  if (filter === 'all') return projects
  return projects.filter((p) => (filter === 'built') === Boolean(p.current_version_id))
}

export type SectorKey = 'realestate' | 'health' | 'fintech' | 'saas' | 'food' | 'education' | 'travel' | 'fitness' | 'commerce' | 'auto' | 'creative' | 'other'

/** Keyword rules, first match wins (Turkish and English). A tag for the card only: it never changes how a project is built. */
const SECTORS: [SectorKey, RegExp][] = [
  ['realestate', /emlak|villa|konut|gayrimenkul|real estate|property|apartment/i],
  ['health', /diş|klinik|doktor|hastane|sağlık|veteriner|eczane|dental|clinic|health|medical/i],
  ['fintech', /fintech|finans|bütçe|yatırım|kripto|banka|ödeme|muhasebe|finance|invest|budget|payment|banking/i],
  ['auto', /araç|araba|oto|kiralama|galeri|rent a car|car rental|vehicle|\bcar\b/i],
  ['food', /restoran|kafe|menü|yemek|pastane|restaurant|menu|cafe|food|bakery/i],
  ['education', /kurs|eğitim|okul|öğrenci|ders|course|education|school|learn/i],
  ['travel', /seyahat|tur |otel|tatil|acente|travel|hotel|trip|tour/i],
  ['fitness', /fitness|spor|stüdyo|yoga|antrenman|gym|workout/i],
  ['commerce', /mağaza|e-ticaret|ürün|sepet|alışveriş|store|shop|e-commerce|cart/i],
  ['creative', /portfolyo|portfolio|fotoğraf|tasarım|ajans|photograph|design|agency|kuaför|salon/i],
  ['saas', /saas|panel|dashboard|yönetim|crm|proje yönetimi|platform|analitik|management|analytics|tool|araçları/i],
]
export function sectorOf(idea: string): SectorKey {
  for (const [key, re] of SECTORS) if (re.test(idea)) return key
  return 'other'
}
