import type { Locale } from '~/i18n'

export function formatDate(iso: string, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function formatCredits(n: number): string {
  return (n > 0 ? '+' : '') + String(n)
}
