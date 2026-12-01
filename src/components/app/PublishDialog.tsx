import { Check, Copy, ExternalLink, MessageCircle } from 'lucide-react'
import { whatsappShare } from '~/lib/share'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '~/components/ui/button'
import { Dialog } from '~/components/ui/dialog'
import { Label } from '~/components/ui/input'
import { useToast } from '~/components/ui/toast'
import type { MessageKey } from '~/i18n'
import { useT } from '~/i18n/context'
import { checkSlug, sitePath, suggestSlug } from '~/lib/slug'
import { checkSlugAvailable, publishSite, unpublishSite, type PublishState } from '~/server/publish'

type Avail = 'idle' | 'checking' | 'free' | { bad: MessageKey }

const SLUG_ERRORS: Record<string, MessageKey> = {
  too_short: 'publish.err.too_short', too_long: 'publish.err.too_long', bad_chars: 'publish.err.bad_chars', reserved: 'publish.err.reserved',
  taken: 'publish.err.taken', rate_limited: 'publish.err.rate_limited', not_found: 'publish.err.save_failed', no_preview: 'publish.err.no_preview',
  unavailable: 'publish.err.save_failed', save_failed: 'publish.err.save_failed',
}

/** Publish dialog: choose the address, see at once whether it is free, put the site online, share the link. */
export function PublishDialog({ open, onClose, projectId, projectName, state, onChanged }: {
  open: boolean
  onClose: () => void
  projectId: string
  projectName: string
  state: PublishState
  onChanged: () => void
}) {
  const t = useT()
  const notify = useToast()
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const current = state.published ? state.slug : null
  const [slug, setSlug] = useState('')
  const [avail, setAvail] = useState<Avail>('idle')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [confirmOff, setConfirmOff] = useState(false)
  const seq = useRef(0)

  // Start fresh each time the dialog OPENS. Not on every change of the site state: publishing changes that state,
  // and the success card must stay on screen.
  const currentRef = useRef(current)
  currentRef.current = current
  useEffect(() => {
    if (!open) return
    setDone(null)
    setError(null)
    setConfirmOff(false)
    setSlug(currentRef.current ?? suggestSlug(projectName))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // instant availability check while typing (short pause so we do not ask on every key)
  useEffect(() => {
    if (!open || done) return
    const local = checkSlug(slug)
    if (!local.ok) {
      setAvail(slug.length === 0 ? 'idle' : { bad: SLUG_ERRORS[local.code]! })
      return
    }
    setAvail('checking')
    const mine = ++seq.current
    const id = setTimeout(() => {
      checkSlugAvailable({ data: { projectId, slug: local.slug } })
        .then((r) => {
          if (mine !== seq.current) return
          setAvail(r.ok ? 'free' : { bad: SLUG_ERRORS[r.code] ?? 'publish.err.save_failed' })
        })
        .catch(() => mine === seq.current && setAvail({ bad: 'publish.err.save_failed' }))
    }, 350)
    return () => clearTimeout(id)
  }, [slug, open, done, projectId])

  const url = (s: string) => `${origin}${sitePath(s)}`
  const confetti = useMemo(
    () => Array.from({ length: 28 }, (_, i) => ({ left: `${(i * 37) % 100}%`, hue: (i * 47) % 360, delay: `${(i % 7) * 60}ms`, dx: `${((i * 53) % 80) - 40}px` })),
    [],
  )

  async function onPublish(e: FormEvent) {
    e.preventDefault()
    const local = checkSlug(slug)
    if (!local.ok || avail !== 'free') return
    setBusy(true)
    setError(null)
    try {
      const res = await publishSite({ data: { projectId, slug: local.slug } })
      if (res.ok) {
        setDone(res.slug)
        onChanged()
      } else setError(t(SLUG_ERRORS[res.code] ?? 'publish.err.save_failed'))
    } catch {
      setError(t('publish.err.save_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function onUnpublish() {
    setBusy(true)
    try {
      const res = await unpublishSite({ data: { projectId } })
      if (res.ok) {
        notify(t('publish.unpublished'))
        onChanged()
        onClose()
      } else setError(t('publish.err.save_failed'))
    } catch {
      setError(t('publish.err.save_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(url(s))
      notify(t('publish.copied'))
    } catch {
      /* clipboard can be blocked; the link is on screen */
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t(done ? 'publish.done.title' : 'publish.title')}>
      {done ? (
        <div className="relative flex flex-col gap-4 overflow-hidden" role="status">
          <div aria-hidden className="gh-confetti pointer-events-none absolute inset-x-0 top-0 h-56">
            {confetti.map((c, i) => (
              <span key={i} style={{ left: c.left, backgroundColor: `oklch(0.75 0.15 ${c.hue})`, animationDelay: c.delay, ['--dx' as string]: c.dx }} />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t('publish.done.body')}</p>
          <a href={url(done)} target="_blank" rel="noopener noreferrer" className="num break-all rounded-xl border bg-surface-subtle px-4 py-3 text-base text-primary underline-offset-2 hover:underline">
            {url(done).replace(/^https?:\/\//, '')}
          </a>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg" className="flex-1">
              <a href={url(done)} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden className="size-4" />
                {t('publish.open')}
              </a>
            </Button>
            <Button type="button" size="lg" variant="outline" className="flex-1" onClick={() => void copy(done)}>
              <Copy aria-hidden className="size-4" />
              {t('publish.copy')}
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full">
              <a href={whatsappShare(url(done))} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden className="size-4" />
                {t('share.whatsapp')}
              </a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('publish.badge.note')}</p>
        </div>
      ) : (
        <form onSubmit={(e) => void onPublish(e)} className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t(current ? 'publish.update.intro' : 'publish.intro')}</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pub-slug">{t('publish.address')}</Label>
            <div className="flex items-center rounded-md border border-input bg-card focus-within:ring-2 focus-within:ring-ring">
              <span className="num select-none pl-3 text-sm text-muted-foreground">/s/</span>
              <input
                id="pub-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                maxLength={30}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="pub-slug-status"
                className="num h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none"
              />
            </div>
            <p id="pub-slug-status" aria-live="polite" className={`flex items-center gap-1.5 text-xs ${avail === 'free' ? 'text-success' : typeof avail === 'object' ? 'text-danger' : 'text-muted-foreground'}`}>
              {avail === 'free' && <Check aria-hidden className="size-3.5" />}
              {avail === 'checking' ? t('publish.checking') : avail === 'free' ? t('publish.free') : typeof avail === 'object' ? t(avail.bad) : t('publish.rules')}
            </p>
          </div>
          <p className="num break-all text-xs text-muted-foreground">{url(checkSlug(slug).ok ? slug.trim().toLowerCase() : '…').replace(/^https?:\/\//, '')}</p>
          {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" disabled={busy || avail !== 'free'} aria-busy={busy}>
            {busy ? t('publish.publishing') : t(current ? 'publish.update' : 'publish.go')}
          </Button>
          {current && (
            <div className="flex flex-col gap-2 border-t pt-3">
              {confirmOff ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted-foreground">{t('publish.off.confirm')}</span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmOff(false)}>{t('dialog.cancel')}</Button>
                  <Button type="button" size="sm" className="bg-danger text-white" disabled={busy} onClick={() => void onUnpublish()}>{t('publish.off')}</Button>
                </div>
              ) : (
                <Button type="button" variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={() => setConfirmOff(true)}>{t('publish.off')}</Button>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">{t('publish.note')}</p>
        </form>
      )}
    </Dialog>
  )
}
