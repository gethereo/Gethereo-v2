import { Plus, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import type { MessageKey } from '~/i18n'
import { useT } from '~/i18n/context'
import { MAX_ENV_VARS } from '~/lib/env-vars'
import { getEnvVars, saveEnvVars } from '~/server/connect'

const ERRORS: Record<string, MessageKey> = {
  bad_name: 'env.err.bad_name', managed: 'env.err.managed', duplicate: 'env.err.duplicate', bad_value: 'env.err.bad_value', too_many: 'env.err.too_many',
  looks_secret: 'env.err.looks_secret', rate_limited: 'env.err.rate_limited', not_found: 'env.err.save_failed', save_failed: 'env.err.save_failed',
}

export function EnvPanel({ projectId }: { projectId: string }) {
  const t = useT()
  const [rows, setRows] = useState<{ name: string; value: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getEnvVars({ data: { projectId } }).then((r) => setRows(r.vars)).catch(() => setRows([]))
  }, [projectId])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const res = await saveEnvVars({ data: { projectId, vars: rows.map((r) => ({ name: r.name.trim(), value: r.value })) } })
      if (res.ok) setSaved(true)
      else setError(t(ERRORS[res.code] ?? 'env.err.save_failed'))
    } catch {
      setError(t('env.err.save_failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('env.intro')}</p>
      <p className="rounded-lg border border-warning/30 bg-warning-subtle p-3 text-sm text-warning">{t('env.warning')}</p>
      <ul className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={i} className="flex items-center gap-2">
            <Input aria-label={t('env.name')} className="num h-10 flex-1 text-sm" placeholder="VITE_APP_NAME" value={r.name} autoComplete="off" spellCheck={false} onChange={(e) => setRows((cur) => cur.map((x, j) => (j === i ? { ...x, name: e.target.value.toUpperCase() } : x)))} />
            <Input aria-label={t('env.value')} className="num h-10 flex-1 text-sm" placeholder={t('env.value')} value={r.value} autoComplete="off" spellCheck={false} onChange={(e) => setRows((cur) => cur.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            <button type="button" aria-label={t('env.remove')} onClick={() => setRows((cur) => cur.filter((_, j) => j !== i))} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {rows.length < MAX_ENV_VARS && (
        <Button type="button" variant="outline" size="sm" className="self-start rounded-full" onClick={() => setRows((cur) => [...cur, { name: 'VITE_', value: '' }])}>
          <Plus aria-hidden className="size-4" />
          {t('env.add')}
        </Button>
      )}
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{error}</p>}
      {saved && <p role="status" className="text-sm text-success">{t('env.saved')}</p>}
      <Button type="submit" size="lg" disabled={busy} aria-busy={busy}>{t('env.save')}</Button>
      <p className="text-xs text-muted-foreground">{t('env.applied')}</p>
    </form>
  )
}
