import { Link } from '@tanstack/react-router'
import { ChevronLeft, Download, Rocket, Settings, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { PhoneDialog } from './PhoneDialog'
import { PublishDialog } from './PublishDialog'
import { getPublishState, type PublishState } from '~/server/publish'
import { sitePath } from '~/lib/slug'
import { LanguageSwitch } from './LanguageSwitch'
import { SettingsDialog, type Tab } from './SettingsDialog'
import { useT } from '~/i18n/context'

type Project = { id: string; name: string; idea: string }

/** Slim top bar of the project workspace: back, project name, version, settings, credits, language. */
export function WorkspaceHeader({ project, versionId, version, balance }: { project: Project; versionId?: string; version?: number; balance: number }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<Tab>('general')
  const [publishOpen, setPublishOpen] = useState(false)
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [pub, setPub] = useState<PublishState>({ published: false })
  const refreshPub = useCallback(() => {
    void getPublishState({ data: { projectId: project.id } }).then(setPub).catch(() => setPub({ published: false }))
  }, [project.id])
  useEffect(() => {
    if (versionId) refreshPub()
  }, [versionId, refreshPub])
  return (
    <header className="relative z-20 flex min-h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <Link to="/projects" aria-label={t('project.back')} className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
        <ChevronLeft aria-hidden className="size-5" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold leading-tight">{project.name}</h1>
        {version !== undefined && (
          <p className="num text-[11px] leading-tight text-muted-foreground">
            {t('workspace.version')} v{version}
          </p>
        )}
      </div>
      {versionId && (
        <>
          {pub.published && (
            <a
              href={sitePath(pub.slug)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t('publish.live')}: ${pub.slug}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-success/40 bg-success-subtle px-2.5 text-xs font-medium text-success focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span aria-hidden className="size-1.5 rounded-full bg-success" />
              <span className="hidden max-w-44 truncate sm:inline">{sitePath(pub.slug)}</span>
            </a>
          )}
          {pub.published && (
            <>
              <button
                type="button"
                onClick={() => setPhoneOpen(true)}
                className="hidden h-9 shrink-0 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
              >
                <Smartphone aria-hidden className="size-4" />
                {t('phone.open')}
              </button>
              <PhoneDialog open={phoneOpen} onClose={() => setPhoneOpen(false)} url={`${typeof window === 'undefined' ? '' : window.location.origin}${sitePath(pub.slug)}`} />
            </>
          )}
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow-[0_0_20px_-4px_var(--primary)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Rocket aria-hidden className="size-4" />
            {pub.published && pub.updateAvailable ? t('publish.update') : t('publish.open_btn')}
          </button>
          <PublishDialog open={publishOpen} onClose={() => setPublishOpen(false)} projectId={project.id} projectName={project.name} state={pub} onChanged={refreshPub} />
        </>
      )}
      {versionId && (
        <button
          type="button"
          onClick={() => {
            setSettingsTab('export')
            setOpen(true)
          }}
          className="hidden h-9 shrink-0 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
        >
          <Download aria-hidden className="size-4" />
          {t('workspace.export')}
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setSettingsTab('general')
          setOpen(true)
        }}
        aria-label={t('settings.open')}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border bg-card text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Settings aria-hidden className="size-4" />
      </button>
      <SettingsDialog key={settingsTab} startTab={settingsTab} open={open} onClose={() => setOpen(false)} project={{ ...project, versionId, versionNumber: version }} />
      <Link to="/credits" aria-label={`${t('nav.credits')}: ${balance}`} className="num inline-flex h-9 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium">
        <span aria-hidden className="size-2 rounded-full bg-primary" />
        {balance}
      </Link>
      <span className="hidden sm:block">
        <LanguageSwitch />
      </span>
    </header>
  )
}
