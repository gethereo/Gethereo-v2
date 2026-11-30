import { Maximize2, Minimize2, MonitorSmartphone, RefreshCw, Smartphone, Tablet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '~/components/ui/button'
import { useT } from '~/i18n/context'
import { DEVICES, PREVIEW_SANDBOX, buildSrcDoc, type DeviceId } from '~/lib/preview'
import { getVersionPreview } from '~/server/builds'

const ICONS = { phone: Smartphone, tablet: Tablet, desktop: MonitorSmartphone } as const

/**
 * The live preview: the real production build of a version, shown in a frame that cannot reach our page,
 * cookies or storage. No sandbox keeps running for it, so it opens instantly and costs nothing.
 */
export function PreviewPane({ versionId, hasVersion }: { versionId?: string; hasVersion: boolean }) {
  const t = useT()
  const [state, setState] = useState<{ id: string; html: string | null } | 'loading' | 'error' | 'none'>('none')
  const [device, setDevice] = useState<DeviceId>('desktop')
  const [full, setFull] = useState(false)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!versionId) {
      setState('none')
      return
    }
    let cancelled = false
    setState('loading')
    getVersionPreview({ data: { id: versionId } })
      .then((r) => !cancelled && setState(r ? { id: versionId, html: r.html } : 'error'))
      .catch(() => !cancelled && setState('error'))
    return () => {
      cancelled = true
    }
  }, [versionId, nonce])

  useEffect(() => {
    if (!full) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [full])

  const doc = useMemo(() => (typeof state === 'object' && state.html ? buildSrcDoc(state.html) : null), [state])
  const width = DEVICES.find((d) => d.id === device)?.width ?? null

  if (!hasVersion || state === 'none') return <Empty title={t('preview.empty.title')} body={t('preview.empty.body')} />
  if (state === 'loading') return <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground" aria-busy="true">{t('preview.loading')}</div>
  if (state === 'error') return <Empty title={t('preview.error.title')} body={t('preview.error.body')} action={<Button variant="outline" onClick={() => setNonce((n) => n + 1)}>{t('error.retry')}</Button>} />
  if (!doc) return <Empty title={t('preview.none.title')} body={t('preview.none.body')} />

  const frame = (
    <iframe
      key={`${versionId}-${nonce}`}
      title={t('preview.title')}
      srcDoc={doc}
      sandbox={PREVIEW_SANDBOX}
      referrerPolicy="no-referrer"
      className="h-full w-full bg-white"
    />
  )

  return (
    <div className={full ? 'fixed inset-0 z-50 flex flex-col bg-background' : 'flex h-full flex-col'}>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
        <div role="group" aria-label={t('preview.device')} className="hidden rounded-md border bg-card p-0.5 md:flex">
          {DEVICES.map((d) => {
            const Icon = ICONS[d.id]
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={device === d.id}
                aria-label={t(`preview.device.${d.id}` as 'preview.device.phone')}
                onClick={() => setDevice(d.id)}
                className={`inline-flex size-8 items-center justify-center rounded ${device === d.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <Icon aria-hidden className="size-4" />
              </button>
            )
          })}
        </div>
        <span className="num truncate text-xs text-muted-foreground md:ml-2">{t('preview.sandboxed')}</span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" aria-label={t('preview.reload')} onClick={() => setNonce((n) => n + 1)}>
            <RefreshCw aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" aria-label={t(full ? 'preview.exitFull' : 'preview.full')} onClick={() => setFull((f) => !f)}>
            {full ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-surface-subtle p-0 md:p-4">
        <div
          className="mx-auto h-full overflow-hidden bg-white md:rounded-lg md:border md:shadow-sm"
          style={width && !full ? { width: `${width}px`, maxWidth: '100%' } : undefined}
        >
          {frame}
        </div>
      </div>
    </div>
  )
}

function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <div aria-hidden className="grid size-14 place-items-center rounded-lg border bg-card text-muted-foreground">
        <MonitorSmartphone className="size-6" />
      </div>
      <p className="font-medium">{title}</p>
      <p className="max-w-xs text-sm text-muted-foreground">{body}</p>
      {action}
    </div>
  )
}
