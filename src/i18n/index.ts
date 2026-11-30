import en from './en.json'
import tr from './tr.json'

export const LOCALES = ['en', 'tr'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'
export const LOCALE_COOKIE = 'gh_lang'

export type MessageKey = keyof typeof en

// Compile-time check: Turkish must have exactly the same keys as English.
const messages: Record<Locale, Record<MessageKey, string>> = { en, tr }

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** Picks the best supported language from an Accept-Language header value. */
export function pickLocaleFromHeader(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE
  const ranked = header
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().split(';')
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
      const weight = q ? Number.parseFloat(q.slice(2)) : 1
      return { lang: tag.toLowerCase().split('-')[0] ?? '', weight: Number.isNaN(weight) ? 0 : weight }
    })
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.weight - a.weight)
  for (const { lang } of ranked) {
    if (isLocale(lang)) return lang
  }
  return DEFAULT_LOCALE
}

export function translate(locale: Locale, key: MessageKey): string {
  return messages[locale][key] ?? messages[DEFAULT_LOCALE][key]
}
