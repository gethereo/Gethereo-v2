import { createServerFn } from '@tanstack/react-start'
import { getCookie, getRequestHeader, setCookie } from '@tanstack/react-start/server'
import { LOCALE_COOKIE, isLocale, pickLocaleFromHeader, type Locale } from '~/i18n'

/** Cookie choice wins; otherwise the browser language (Accept-Language); otherwise English. */
export const getLocale = createServerFn({ method: 'GET' }).handler(async (): Promise<Locale> => {
  const saved = getCookie(LOCALE_COOKIE)
  if (isLocale(saved)) return saved
  return pickLocaleFromHeader(getRequestHeader('accept-language'))
})

export const setLocale = createServerFn({ method: 'POST' })
  .validator((data: unknown): Locale => {
    if (!isLocale(data)) throw new Error('Unsupported language')
    return data
  })
  .handler(async ({ data }) => {
    setCookie(LOCALE_COOKIE, data, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
    return data
  })
