import { Link } from '@tanstack/react-router'
import { ChevronLeft, Database, GitBranch } from 'lucide-react'
import { useState } from 'react'
import { GithubDialog } from './GithubDialog'
import { SupabaseDialog } from './SupabaseDialog'
import { LanguageSwitch } from './LanguageSwitch'
import { useT } from '~/i18n/context'

/** Slim top bar of the project workspace: back, project name, version, credits, language. */
export function WorkspaceHeader({ projectId, name, version, balance }: { projectId: string; name: string; version?: number; balance: number }) {
  const t = useT()
  const [dialog, setDialog] = useState<'github' | 'supabase' | null>(null)
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <Link to="/projects" aria-label={t('project.back')} className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
        <ChevronLeft aria-hidden className="size-5" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold leading-tight">{name}</h1>
        {version !== undefined && (
          <p className="num text-[11px] leading-tight text-muted-foreground">
            {t('workspace.version')} v{version}
          </p>
        )}
      </div>
      {version !== undefined && (
        <>
          <button type="button" onClick={() => setDialog('supabase')} aria-label={t('supabase.open')} className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border bg-card text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Database aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={() => setDialog('github')} aria-label={t('github.open')} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border bg-card px-2.5 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <GitBranch aria-hidden className="size-4" />
            <span className="hidden sm:inline">{t('github.open')}</span>
          </button>
          <GithubDialog open={dialog === 'github'} onClose={() => setDialog(null)} projectId={projectId} projectName={name} />
          <SupabaseDialog open={dialog === 'supabase'} onClose={() => setDialog(null)} projectId={projectId} />
        </>
      )}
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
