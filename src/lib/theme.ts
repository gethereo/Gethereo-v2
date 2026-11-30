export const THEMES = ['dark', 'light', 'system'] as const
export type Theme = (typeof THEMES)[number]
export const THEME_COOKIE = 'gh_theme'
export const DEFAULT_THEME: Theme = 'dark'

export function isTheme(v: unknown): v is Theme {
  return typeof v === 'string' && (THEMES as readonly string[]).includes(v)
}

/** The value of <html data-theme>. Always written, so the stylesheet never has to guess. */
export function themeAttribute(theme: Theme): Theme {
  return theme
}

export function nextTheme(current: Theme): Theme {
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]!
}
