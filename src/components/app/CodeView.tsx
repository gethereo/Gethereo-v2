import { useEffect, useMemo, useState } from 'react'
import { Download, FileText, Folder, RotateCcw } from 'lucide-react'
import { useRouter } from '@tanstack/react-router'
import { Button } from '~/components/ui/button'
import { useToast } from '~/components/ui/toast'
import { useLocale, useT } from '~/i18n/context'
import { formatDate } from '~/lib/format'
import { highlight, langOf } from '~/lib/highlight'
import { createZip, treeRows, zipName } from '~/lib/zip'
import { getVersionFiles, type FileView, type VersionView } from '~/server/builds'
import { restoreVersion } from '~/server/versions'

/** Read-only view of a version's files: file tree, numbered code, copy, and a .zip download. */
export function CodeView({ projectName, versions }: { projectName: string; versions: VersionView[] }) {
  const t = useT()
  const locale = useLocale()
  const [versionId, setVersionId] = useState(versions[0]?.id)
  const [loaded, setLoaded] = useState<{ id: string; number: number; files: FileView[] } | 'error' | 'loading'>('loading')
  const [path, setPath] = useState<string | undefined>()
  const [copied, setCopied] = useState(false)
  const notify = useToast()
  const router = useRouter()
  const [restoring, setRestoring] = useState(false)
  const [treeOpen, setTreeOpen] = useState(false)
  const [wide, setWide] = useState(false)

  // Wide screens show the file list next to the code; phones keep it folded so the code is visible.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  // A newer version appeared (a build just finished): jump to it.
  const newest = versions[0]?.id
  useEffect(() => setVersionId(newest), [newest])

  useEffect(() => {
    if (!versionId) return
    let cancelled = false
    setLoaded('loading')
    getVersionFiles({ data: { id: versionId } })
      .then((r) => {
        if (cancelled) return
        if (!r) return setLoaded('error')
        setLoaded({ id: versionId, number: r.number, files: r.files })
        setPath((cur) => (cur && r.files.some((f) => f.path === cur) ? cur : r.files.find((f) => f.path === 'src/App.tsx')?.path ?? r.files[0]?.path))
      })
      .catch(() => !cancelled && setLoaded('error'))
    return () => {
      cancelled = true
    }
  }, [versionId])

  const files = typeof loaded === 'object' ? loaded.files : []
  const rows = useMemo(() => treeRows(files.map((f) => f.path)), [files])
  const current = files.find((f) => f.path === path)
  const lines = useMemo(() => (current ? highlight(current.content, langOf(current.path)) : []), [current])

  if (versions.length === 0) return <p className="mt-6 rounded-md bg-surface-subtle p-4 text-sm text-muted-foreground">{t('code.empty')}</p>

  function download() {
    if (typeof loaded !== 'object') return
    const bytes = createZip(loaded.files, zipName(projectName, loaded.number).replace(/\.zip$/, ''))
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/zip' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = zipName(projectName, loaded.number)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function restore() {
    if (!versionId) return
    setRestoring(true)
    try {
      const res = await restoreVersion({ data: { versionId } })
      if (res.ok) {
        notify(t('toast.restored'))
        await router.invalidate()
      } else notify(t('code.restore.error'), 'error')
    } catch {
      notify(t('code.restore.error'), 'error')
    } finally {
      setRestoring(false)
    }
  }

  async function copy() {
    if (!current) return
    try {
      await navigator.clipboard.writeText(current.content)
      setCopied(true)
      notify(t('toast.copied'))
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard can be blocked */
    }
  }

  return (
    <section className="mt-6" aria-label={t('code.title')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t('code.version')}</span>
          <select
            className="h-9 rounded-md border bg-card px-2 text-sm"
            value={versionId}
            onChange={(e) => setVersionId(e.target.value)}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.number} · {formatDate(v.createdAt, locale)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2">
          {versionId !== versions[0]?.id && (
            <Button variant="outline" size="sm" onClick={() => void restore()} disabled={restoring} aria-busy={restoring}>
              <RotateCcw aria-hidden className="size-4" /> {t('code.restore')}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={download} disabled={typeof loaded !== 'object'}>
            <Download aria-hidden className="size-4" /> {t('code.download')}
          </Button>
        </div>
      </div>
      {versions.find((v) => v.id === versionId)?.summary && (
        <p className="mt-2 text-xs text-muted-foreground">{versions.find((v) => v.id === versionId)?.summary}</p>
      )}

      {loaded === 'loading' && <p className="mt-4 text-sm text-muted-foreground">{t('code.loading')}</p>}
      {loaded === 'error' && <p role="alert" className="mt-4 rounded-md bg-danger-subtle p-3 text-sm text-danger">{t('code.error')}</p>}

      {typeof loaded === 'object' && (
        <div className="mt-4 grid gap-3 md:grid-cols-[14rem_1fr]">
          <details
            className="rounded-md border bg-card"
            open={wide || treeOpen}
            onToggle={(e) => !wide && setTreeOpen((e.currentTarget as HTMLDetailsElement).open)}
          >
            <summary className={`px-3 py-2 text-sm font-medium ${wide ? "pointer-events-none" : "cursor-pointer"}`}>
              {t('code.files')} <span className="num text-muted-foreground">({files.length})</span>
            </summary>
            <ul className="max-h-64 overflow-auto border-t py-1 md:max-h-[28rem]">
              {rows.map((r) => (
                <li key={r.path}>
                  {r.isFile ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPath(r.path)
                        if (!wide) setTreeOpen(false)
                      }}
                      aria-current={r.path === path}
                      style={{ paddingLeft: `${0.75 + r.depth * 0.9}rem` }}
                      className={`flex min-h-9 w-full items-center gap-2 pr-3 text-left text-sm ${r.path === path ? 'bg-accent-subtle font-medium text-primary' : 'hover:bg-accent'}`}
                    >
                      <FileText aria-hidden className="size-3.5 shrink-0" />
                      <span className="truncate">{r.name}</span>
                    </button>
                  ) : (
                    <div style={{ paddingLeft: `${0.75 + r.depth * 0.9}rem` }} className="flex min-h-8 items-center gap-2 pr-3 text-xs text-muted-foreground">
                      <Folder aria-hidden className="size-3.5 shrink-0" />
                      <span className="truncate">{r.name}</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </details>

          <div className="min-w-0 rounded-md border bg-card">
            <div className="flex items-center justify-between gap-3 border-b px-3 py-2">
              <span className="num truncate text-xs">{current?.path}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="num text-xs text-muted-foreground">{lines.length} {t('code.lines')}</span>
                <Button variant="ghost" size="sm" onClick={() => void copy()}>
                  {copied ? t('code.copied') : t('code.copy')}
                </Button>
              </span>
            </div>
            <pre tabIndex={0} role="region" aria-label={current?.path ?? t('code.title')} className="num max-h-[28rem] overflow-auto py-2 text-xs leading-5 focus-visible:outline-2 focus-visible:outline-ring">
              {lines.map((line, i) => (
                <div key={i} className="flex">
                  <span aria-hidden className="w-10 shrink-0 select-none pr-3 text-right text-muted-foreground">{i + 1}</span>
                  <code className="whitespace-pre pr-3">
                    {line.length === 0
                      ? ' '
                      : line.map((tok, j) => (tok.kind === 'plain' ? tok.text : <span key={j} className={`tok-${tok.kind}`}>{tok.text}</span>))}
                  </code>
                </div>
              ))}
            </pre>
          </div>
        </div>
      )}
    </section>
  )
}
