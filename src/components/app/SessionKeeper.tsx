import { useEffect } from 'react'
import { getSession } from '~/server/auth'

/**
 * Keeps the sign-in alive: when the app comes back to the front (phone unlocked, tab opened again) and every 30
 * minutes while it is open, the session is refreshed once, quietly, so an expired access token is renewed in one
 * place instead of by many requests at the same time. Nothing is shown; signing out is the only way out.
 */
export function SessionKeeper() {
  useEffect(() => {
    let busy = false
    let last = Date.now()
    const refresh = () => {
      if (busy) return
      busy = true
      last = Date.now()
      void getSession().catch(() => undefined).finally(() => {
        busy = false
      })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 60_000) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)
    const timer = window.setInterval(refresh, 30 * 60_000)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', refresh)
      window.clearInterval(timer)
    }
  }, [])
  return null
}
