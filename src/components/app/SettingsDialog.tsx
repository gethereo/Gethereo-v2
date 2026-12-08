import { useRouter } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { Dialog } from '~/components/ui/dialog'
import { Input, Label } from '~/components/ui/input'
import { useToast } from '~/components/ui/toast'
import { useT } from '~/i18n/context'
import { downloadZip } from '~/lib/download'
import { cn } from '~/lib/utils'
import { getVersionFiles } from '~/server/builds'
import { archiveProject, renameProject } from '~/server/projects'
import { EnvPanel } from './EnvPanel'
import { GithubPanel } from './GithubPanel'
import { SupabasePanel } from './SupabasePanel'

export const TABS = ['general', 'github', 'supabase', 'env', 'domain', 'export'] as const
export type Tab = (typeof TABS)[number]
type Project = { id: string; name: string; idea: string; versionId?: string; versionNumber?: number }

/** Project settings and integrations in one place: general, GitHub, Supabase, variables and export. */
export function SettingsDialog({ open, onClose, project, startTab }: { open: boolean; onClose: () => void; project: Project; startTab?: Tab }) {
  const t = useT()
  const [tab, setTab] = useState<Tab>(startTab ?? 'general')
  return (
    <Dialog open={open} onClose={onClose} title={t('settings.title')}>
      <div role="tablist" aria-label={t('settings.title')} className="-mx-1 flex gap-1 overflow-x-auto pb-1 [mask-image:linear-gradient(90deg,black_86%,transparent)] [scrollbar-width:none]">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls="settings-panel"
            onClick={() => setTab(k)}
            className={cn(
              'min-h-10 shrink-0 rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === k ? 'border-primary/60 bg-accent-subtle text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`settings.tab.${k}`)}
          </button>
        ))}
      </div>
      <div id="settings-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'general' && <General project={project} onClose={onClose} />}
        <LegalLinks />
        {tab === 'github' && <GithubPanel projectId={project.id} projectName={project.name} hasVersion={Boolean(project.versionId)} />}
        {tab === 'supabase' && <SupabasePanel projectId={project.id} />}
        {tab === 'env' && <EnvPanel projectId={project.id} />}
        {tab === 'domain' && <DomainTab />}
        {tab === 'export' && <ExportTab project={project} />}
      </div>
    </Dialog>
  )
}

function LegalLinks() {
  const t = useT()
  return (
    <p className="mt-6 flex gap-4 border-t pt-4 text-xs text-muted-foreground">
      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">{t('legal.privacy')}</a>
      <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">{t('legal.terms')}</a>
    </p>
  )
}

function General({ project, onClose }: { project: Project; onClose: () => void }) {
  const t = useT()
  const router = useRouter()
  const notify = useToast()
  const [name, setName] = useState(project.name)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  async function onRename(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await renameProject({ data: { id: project.id, name: name.trim() } })
      if (res.ok) {
        notify(t('toast.renamed'))
        await router.invalidate()
      } else notify(t('projects.rename.error'), 'error')
    } catch {
      notify(t('projects.rename.error'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    setBusy(true)
    try {
      const res = await archiveProject({ data: { id: project.id } })
      if (res.ok) {
        notify(t('toast.deleted'))
        onClose()
        await router.navigate({ to: '/projects' })
      } else notify(t('projects.delete.error'), 'error')
    } catch {
      notify(t('projects.delete.error'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={(e) => void onRename(e)} className="flex flex-col gap-2">
        <Label htmlFor="settings-name">{t('projects.rename.label')}</Label>
        <div className="flex gap-2">
          <Input id="settings-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={busy || name.trim().length < 1 || name.trim() === project.name}>{t('projects.rename.save')}</Button>
        </div>
      </form>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{t('settings.idea')}</p>
        <p className="line-clamp-6 break-words rounded-lg border bg-surface-subtle p-3 text-sm text-muted-foreground">{project.idea}</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-danger/30 p-3">
        <p className="text-sm font-medium text-danger">{t('settings.danger')}</p>
        {confirm ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{t('settings.delete.confirm')}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setConfirm(false)}>{t('dialog.cancel')}</Button>
            <Button type="button" size="sm" className="bg-danger text-white" disabled={busy} onClick={() => void onDelete()}>{t('projects.delete')}</Button>
          </div>
        ) : (
          <Button type="button" variant="outline" size="sm" className="self-start text-danger" onClick={() => setConfirm(true)}>{t('projects.delete')}</Button>
        )}
      </div>
    </div>
  )
}

function ExportTab({ project }: { project: Project }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  if (!project.versionId) return <p role="status" className="text-sm text-muted-foreground">{t('github.err.no_version')}</p>
  async function onZip() {
    setBusy(true)
    setError(false)
    try {
      const res = await getVersionFiles({ data: { id: project.versionId! } })
      if (res) downloadZip(res.files, project.name, res.number)
      else setError(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t('settings.export.body')}</p>
      <Button type="button" size="lg" variant="outline" disabled={busy} aria-busy={busy} onClick={() => void onZip()}>
        <Download aria-hidden className="size-4" />
        {t('code.download')}
      </Button>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{t('github.err.github_error')}</p>}
    </div>
  )
}

/** Announcement only: nothing here can be pressed that does not work. The rules for the later build are in docs/CUSTOM-DOMAINS.md. */
function DomainTab() {
  const t = useT()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{t('domain.title')}</h3>
        <Badge tone="accent">{t('domain.soon')}</Badge>
      </div>
      <Input aria-label={t('domain.title')} disabled placeholder={t('domain.placeholder')} />
      <p className="text-sm text-muted-foreground">{t('domain.body')}</p>
    </div>
  )
}
