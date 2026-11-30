import { Link, getRouteApi } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { LanguageSwitch } from './LanguageSwitch'
import { ThemeSwitch } from './ThemeSwitch'
import { useT } from '~/i18n/context'

const rootApi = getRouteApi('__root__')

/** Slim top bar of the project workspace: back, project name, version, credits, theme, language. */
export function WorkspaceHeader({ name, version, balance }: { name: string; version?: number; balance: number }) {
  const t = useT()
  const { theme } = rootApi.useRouteContext()
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-xl">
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
      <Link to="/credits" aria-label={`${t('nav.credits')}: ${balance}`} className="num inline-flex h-9 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium">
        <span aria-hidden className="size-2 rounded-full bg-primary" />
        {balance}
      </Link>
      <ThemeSwitch theme={theme} />
      <span className="hidden sm:block">
        <LanguageSwitch />
      </span>
    </header>
  )
}
