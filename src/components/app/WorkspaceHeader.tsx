import { Link } from '@tanstack/react-router'
import { ChevronLeft, Database, GitBranch, MoreHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { GithubDialog } from './GithubDialog'
import { SupabaseDialog } from './SupabaseDialog'
import { LanguageSwitch } from './LanguageSwitch'
import { useT } from '~/i18n/context'

const chip = 'inline-flex shrink-0 items-center rounded-md border bg-card text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const item = 'flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Slim top bar of the project workspace: back, project name, version, credits, language. */
export function WorkspaceHeader({ projectId, name, version, balance }: { projectId: string; name: string; version?: number; balance: number }) {
  const t = useT()
  const [dialog, setDialog] = useState<'github' | 'supabase' | null>(null)
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [menu])
  return (
    <header className="relative z-20 flex min-h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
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
          <div className="hidden items-center gap-2 sm:flex">
            <button type="button" onClick={() => setDialog('supabase')} aria-label={t('supabase.open')} className={`${chip} size-9 justify-center`}>
              <Database aria-hidden className="size-4" />
            </button>
            <button type="button" onClick={() => setDialog('github')} aria-label={t('github.open')} className={`${chip} h-9 gap-1.5 px-2.5 text-sm`}>
              <GitBranch aria-hidden className="size-4" />
              {t('github.open')}
            </button>
          </div>
          <div ref={menuRef} className="relative sm:hidden">
            <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label={t('workspace.actions')} onClick={() => setMenu((v) => !v)} className={`${chip} size-9 justify-center`}>
              <MoreHorizontal aria-hidden className="size-5" />
            </button>
            {menu && (
              <div role="menu" aria-label={t('workspace.actions')} className="studio-panel absolute right-0 top-11 z-30 flex w-60 flex-col rounded-xl p-1.5 shadow-xl">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setDialog('supabase') }} className={item}>
                  <Database aria-hidden className="size-4 text-primary" />
                  {t('supabase.open')}
                </button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setDialog('github') }} className={item}>
                  <GitBranch aria-hidden className="size-4 text-primary" />
                  {t('github.open')}
                </button>
              </div>
            )}
          </div>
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
