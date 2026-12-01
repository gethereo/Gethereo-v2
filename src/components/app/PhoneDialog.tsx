import { useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'
import { Dialog } from '~/components/ui/dialog'
import { useToast } from '~/components/ui/toast'
import { useT } from '~/i18n/context'
import { whatsappShare } from '~/lib/share'

/** A QR code of the live site, made in the browser (nothing is sent anywhere): scan it and the site opens on the phone. */
export function PhoneDialog({ open, onClose, url }: { open: boolean; onClose: () => void; url: string }) {
  const t = useT()
  const notify = useToast()
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    void import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(url, { margin: 1, width: 280, color: { dark: '#0b0d12', light: '#ffffff' } }).then((d) => !cancelled && setSrc(d)),
    )
    return () => {
      cancelled = true
      setSrc(null)
    }
  }, [open, url])
  return (
    <Dialog open={open} onClose={onClose} title={t('phone.title')}>
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-sm text-muted-foreground">{t('phone.body')}</p>
        <div className="grid size-[280px] max-w-full place-items-center rounded-xl bg-white p-1">
          {src ? <img src={src} alt={url} width={280} height={280} className="size-full" /> : <span className="text-sm text-slate-500" aria-busy="true">…</span>}
        </div>
        <p className="num max-w-full break-all text-xs text-muted-foreground">{url}</p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(url).then(() => notify(t('toast.linkcopied'))).catch(() => undefined)
            }}
          >
            {t('phone.copy')}
          </Button>
          <Button asChild variant="outline">
            <a href={whatsappShare(url)} target="_blank" rel="noopener noreferrer">{t('share.whatsapp')}</a>
          </Button>
          <Button type="button" onClick={onClose}>{t('phone.close')}</Button>
        </div>
      </div>
    </Dialog>
  )
}
