import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useToast } from '~/components/ui/toast'
import { useT } from '~/i18n/context'
import { restoreVersion } from '~/server/versions'

type V = { id: string; number: number; summary?: string | null }

/**
 * Every version of the project as a dot on a line, oldest to newest. Press a dot and the stage shows that version at
 * once (no cost, no model); one more press restores it as the newest. Hidden until there are two versions.
 */
export function VersionTimeline({ versions, currentId, latestId, onSelect }: { versions: V[]; currentId: string; latestId: string; onSelect: (id: string) => void }) {
  const t = useT()
  const router = useRouter()
  const notify = useToast()
  const [busy, setBusy] = useState(false)
  if (versions.length < 2) return null
  const ordered = [...versions].sort((a, b) => a.number - b.number)
  const viewing = ordered.find((v) => v.id === currentId)
  const old = currentId !== latestId

  async function restore() {
    setBusy(true)
    try {
      const res = await restoreVersion({ data: { versionId: currentId } })
      if (res.ok) {
        notify(t('toast.restored'))
        onSelect(latestId)
        await router.invalidate()
      } else notify(t('code.restore.error'), 'error')
    } catch {
      notify(t('code.restore.error'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="glass absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2" role="group" aria-label={t('timeline.label')}>
      <ol className="flex items-center gap-1.5 overflow-x-auto">
        {ordered.map((v, i) => (
          <li key={v.id} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden className="h-px w-3 bg-white/20" />}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(v.id)}
              aria-label={`v${v.number}`}
              aria-current={v.id === currentId}
              title={v.summary ?? `v${v.number}`}
              className={`num grid shrink-0 place-items-center rounded-full border text-[10px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${v.id === currentId ? 'size-7 border-primary bg-primary font-bold text-primary-foreground shadow-[0_0_16px_-2px_var(--primary)]' : 'size-5 border-white/25 text-muted-foreground hover:border-primary/60 hover:text-foreground'}`}
            >
              {v.id === currentId ? v.number : ''}
            </button>
          </li>
        ))}
      </ol>
      {old && (
        <>
          <button type="button" onClick={() => onSelect(latestId)} className="text-xs text-muted-foreground hover:text-foreground">{t('timeline.latest')}</button>
          <button type="button" onClick={() => void restore()} disabled={busy} aria-busy={busy} className="btn-premium inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs">
            <RotateCcw aria-hidden className="size-3.5" />
            {t('code.restore')}{viewing ? ` v${viewing.number}` : ''}
          </button>
        </>
      )}
    </div>
  )
}
