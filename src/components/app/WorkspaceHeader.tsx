import { Link } from '@tanstack/react-router'
import { ChevronLeft, Settings } from 'lucide-react'
import { useState } from 'react'
import { LanguageSwitch } from './LanguageSwitch'
import { SettingsDialog } from './SettingsDialog'
import { useT } from '~/i18n/context'

type Project = { id: string; name: string; idea: string }

/** Slim top bar of the project workspace: back, project name, version, settings, credits, language. */
export function WorkspaceHeader({ project, versionId, version, balance }: { project: Project; versionId?: string; version?: number; balance: number }) {
  const t = useT()
  const [open, setOpen] = useState(false)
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('settings.open')}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border bg-card text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Settings aria-hidden className="size-4" />
      </button>
      <SettingsDialog open={open} onClose={() => setOpen(false)} project={{ ...project, versionId, versionNumber: version }} />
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
