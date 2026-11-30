import { createServerFn } from '@tanstack/react-start'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { DEFAULT_THEME, THEME_COOKIE, isTheme, type Theme } from '~/lib/theme'

export const getTheme = createServerFn({ method: 'GET' }).handler(async (): Promise<Theme> => {
  const saved = getCookie(THEME_COOKIE)
  return isTheme(saved) ? saved : DEFAULT_THEME
})

export const setTheme = createServerFn({ method: 'POST' })
  .validator((d: unknown): Theme => {
    if (!isTheme(d)) throw new Error('Unsupported theme')
    return d
  })
  .handler(async ({ data }) => {
    setCookie(THEME_COOKIE, data, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
    return data
  })
