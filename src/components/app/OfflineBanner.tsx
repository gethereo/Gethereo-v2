import { WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useT } from '~/i18n/context'

/** A slim banner while the device has no connection. What is already on screen stays visible. */
export function OfflineBanner() {
  const t = useT()
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  if (!offline) return null
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-warning-subtle px-3 py-2 text-sm text-warning">
      <WifiOff aria-hidden className="size-4" />
      {t('offline.banner')}
    </div>
  )
}
