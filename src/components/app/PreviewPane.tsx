import { ExternalLink, Maximize2, Minimize2, MonitorSmartphone, RefreshCw, Smartphone, Tablet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '~/components/ui/button'
import { useT } from '~/i18n/context'
import { BuildStage } from '~/components/app/BuildStage'
import { useLiveBuild } from '~/lib/live-build'
import { extractPalette } from '~/lib/palette'
import { DEVICES, PREVIEW_SANDBOX, buildSrcDoc, previewFit, type DeviceId } from '~/lib/preview'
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
  const [revealKey, setRevealKey] = useState(0)
  const live = useLiveBuild()
  const seenVersion = useRef(versionId)
  // a new version appears like a curtain going up
  useEffect(() => {
    if (versionId && seenVersion.current !== versionId) setRevealKey((k) => k + 1)
    seenVersion.current = versionId
  }, [versionId])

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
  const tint = useMemo(() => (typeof state === 'object' && state.html ? extractPalette(state.html) : []), [state])
  const virtualWidth = DEVICES.find((d) => d.id === device)?.width ?? 1280
  // measure the area, so the page can be laid out at a real screen width and scaled to fit it
  const area = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => entry && setSize({ w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [state, full])
  const fit = previewFit(size.w, virtualWidth)

  if ((!hasVersion || state === 'none') && live) return <BuildStage live={live} />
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
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2.5">
        <div role="group" aria-label={t('preview.device')} className="glass hidden rounded-full p-1 md:flex">
          {DEVICES.map((d) => {
            const Icon = ICONS[d.id]
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={device === d.id}
                aria-label={t(`preview.device.${d.id}` as 'preview.device.phone')}
                onClick={() => setDevice(d.id)}
                className={`inline-flex size-8 items-center justify-center rounded-full ${device === d.id ? 'btn-premium' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <Icon aria-hidden className="size-4" />
              </button>
            )
          })}
        </div>
        <span className="glass inline-flex min-w-0 items-center gap-2 rounded-full px-3 py-1 text-xs text-muted-foreground">
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success shadow-[0_0_8px_var(--success)]" />
          <span className="truncate">{t('preview.live')}</span>
        </span>
        <div className="glass flex items-center gap-0.5 rounded-full p-1">
          {versionId && (
            <a
              href={`/preview/${versionId}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('preview.newtab')}
              className="inline-flex h-9 items-center justify-center rounded-full px-3 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ExternalLink aria-hidden className="size-4" />
            </a>
          )}
          <Button variant="ghost" size="sm" aria-label={t('preview.reload')} onClick={() => setNonce((n) => n + 1)}>
            <RefreshCw aria-hidden className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" aria-label={t(full ? 'preview.exitFull' : 'preview.full')} onClick={() => setFull((f) => !f)}>
            {full ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
          </Button>
        </div>
      </div>
      <div ref={area} className="dot-grid relative isolate min-h-0 flex-1 overflow-hidden bg-surface-subtle/40 md:p-6">
        {tint.length > 0 && (
          // the room is lit in the colours of the site that stands in it
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700" style={{ background: `radial-gradient(62% 58% at 50% 108%, ${tint[0]}99, transparent 72%), radial-gradient(48% 44% at 4% -4%, ${tint[1] ?? tint[0]}70, transparent 72%), radial-gradient(40% 40% at 100% 0%, ${tint[0]}48, transparent 72%)` }} />
        )}
        {fit.native || size.h === 0 ? (
          <div key={`n-${revealKey}`} className={`h-full w-full overflow-hidden bg-white md:rounded-[1.75rem] md:shadow-[0_40px_100px_-30px_var(--primary)] md:ring-1 md:ring-foil/40 ${revealKey > 0 ? 'reveal-in' : ''}`}>{frame}</div>
        ) : (
          <div key={`s-${revealKey}`} className={`mx-auto h-full overflow-hidden rounded-[1.75rem] bg-white shadow-[0_40px_100px_-30px_var(--primary)] ring-1 ring-foil/40 transition-[width] duration-300 ease-out motion-reduce:transition-none ${revealKey > 0 ? 'reveal-in' : ''}`} style={{ width: Math.round(virtualWidth * fit.scale) }}>
            <div style={{ width: virtualWidth, height: Math.ceil(size.h / fit.scale), transform: `scale(${fit.scale})`, transformOrigin: 'top left' }}>{frame}</div>
          </div>
        )}
      </div>
      {/* The badge lives in its own strip under the frame, so it can never cover the app's own bottom menu. */}
      <div className="flex shrink-0 items-center justify-end border-t px-3 py-1">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] text-muted-foreground opacity-80 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-primary" />
          {t('preview.badge')}
        </a>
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
