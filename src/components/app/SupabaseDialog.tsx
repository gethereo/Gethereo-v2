import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '~/components/ui/button'
import { Dialog } from '~/components/ui/dialog'
import { Input, Label } from '~/components/ui/input'
import type { MessageKey } from '~/i18n'
import { useT } from '~/i18n/context'
import { clearSupabaseConnection, getConnection, saveSupabaseConnection } from '~/server/connect'

const ERRORS: Record<string, MessageKey> = {
  bad_url: 'supabase.err.bad_url', bad_key: 'supabase.err.bad_key', secret_key: 'supabase.err.secret_key',
  rate_limited: 'supabase.err.rate_limited', not_found: 'supabase.err.save_failed', save_failed: 'supabase.err.save_failed',
}

export function SupabaseDialog({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId: string }) {
  const t = useT()
  const [saved, setSaved] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setKey('')
      setError(null)
      return
    }
    void getConnection({ data: { projectId } }).then((r) => setSaved(r.supabaseUrl)).catch(() => setSaved(null))
  }, [open, projectId])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await saveSupabaseConnection({ data: { projectId, url, anonKey: key } })
      if (res.ok) {
        setSaved(res.url)
        setUrl('')
        setKey('')
      } else setError(t(ERRORS[res.code] ?? 'supabase.err.save_failed'))
    } catch {
      setError(t('supabase.err.save_failed'))
    } finally {
      setBusy(false)
    }
  }

  async function onDisconnect() {
    setBusy(true)
    try {
      const res = await clearSupabaseConnection({ data: { projectId } })
      if (res.ok) setSaved(null)
      else setError(t('supabase.err.save_failed'))
    } catch {
      setError(t('supabase.err.save_failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t('supabase.title')}>
      {saved ? (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm">{t('supabase.connected')}</p>
          <p className="num break-all rounded-lg border bg-surface-subtle px-3 py-2 text-sm">{saved.replace('https://', '')}</p>
          <p className="text-sm text-muted-foreground">{t('supabase.applied')}</p>
          {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{error}</p>}
          <Button type="button" variant="outline" disabled={busy} onClick={() => void onDisconnect()}>{t('supabase.disconnect')}</Button>
        </div>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t('supabase.intro')}</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sb-url">{t('supabase.url')}</Label>
            <Input id="sb-url" type="url" inputMode="url" autoComplete="off" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sb-key">{t('supabase.key')}</Label>
            <Input id="sb-key" type="password" autoComplete="off" spellCheck={false} required value={key} onChange={(e) => setKey(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t('supabase.key.help')}</p>
          </div>
          {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" disabled={busy || url.trim().length < 12 || key.trim().length < 30} aria-busy={busy}>{t('supabase.submit')}</Button>
        </form>
      )}
    </Dialog>
  )
}
