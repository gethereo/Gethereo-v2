import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { Code2, Eye, MessageSquare, PanelLeft, PanelsTopLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BuildPanel } from '~/components/app/BuildPanel'
import { CodeView } from '~/components/app/CodeView'
import { Header } from '~/components/app/Header'
import { PageSkeleton } from '~/components/app/Skeleton'
import { PreviewPane } from '~/components/app/PreviewPane'
import { VersionTimeline } from '~/components/app/VersionTimeline'
import { Orb } from '~/components/app/Orb'
import { WorkspaceHeader } from '~/components/app/WorkspaceHeader'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { useT } from '~/i18n/context'
import { getProjectPage } from '~/server/builds'

export const Route = createFileRoute('/projects/$id')({
  beforeLoad: ({ context }) => {
    if (!context.session.user) throw redirect({ to: '/login' })
  },
  // ?start=1 comes from the start screen: the person already pressed the build button, so the build begins right away
  validateSearch: (search: Record<string, unknown>): { start?: 1 } => (search.start === 1 || search.start === '1' ? { start: 1 } : {}),
  loader: ({ params }) => getProjectPage({ data: { id: params.id } }),
  pendingComponent: () => <PageSkeleton />,
  component: ProjectPage,
})

type View = 'chat' | 'preview' | 'code'

function ProjectPage() {
  const t = useT()
  const page = Route.useLoaderData()
  const { start } = Route.useSearch()
  const [view, setView] = useState<View>('chat')
  // Stage: on wide screens the page fills the whole space and the chat floats over it as a glass panel.
  const [stage, setStage] = useState(true)
  const [chatOpen, setChatOpen] = useState(true)
  const [viewId, setViewId] = useState<string | null>(null)
  useEffect(() => {
    try {
      if (window.localStorage.getItem('gh.stage') === '0') setStage(false)
    } catch {
      /* storage can be blocked */
    }
  }, [])
  const chooseStage = (on: boolean) => {
    setStage(on)
    try {
      window.localStorage.setItem('gh.stage', on ? '1' : '0')
    } catch {
      /* storage can be blocked */
    }
  }
  const newestId = page?.versions[0]?.id
  useEffect(() => setViewId(null), [newestId])

  if (!page) {
    return (
      <div className="flex min-h-dvh flex-col">
        <Header signedIn />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
          <Link to="/projects" className="text-sm text-muted-foreground underline">
            {t('project.back')}
          </Link>
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>{t('project.notfound')}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">{t('project.notfound.body')}</CardContent>
          </Card>
        </main>
      </div>
    )
  }

  const latest = page.versions[0]
  const hasVersion = page.versions.length > 0
  // On wide screens the chat is always visible, so "chat" means "show the preview on the right".
  const right: 'preview' | 'code' = view === 'code' && hasVersion ? 'code' : 'preview'
  const tabs: { id: View; label: string; Icon: typeof Eye; show: boolean }[] = [
    { id: 'chat', label: t('workspace.chat'), Icon: MessageSquare, show: true },
    { id: 'preview', label: t('workspace.preview'), Icon: Eye, show: true },
    { id: 'code', label: t('workspace.code'), Icon: Code2, show: hasVersion },
  ]

  return (
    <div className="group/ws flex h-dvh flex-col overflow-hidden overscroll-none bg-background">
      <WorkspaceHeader project={{ id: page.project.id, name: page.project.name, idea: page.project.idea }} versionId={latest?.id} version={latest?.number} balance={page.balance} />

      <main className={`min-h-0 flex-1 ${stage ? 'lg:relative' : 'lg:grid lg:grid-cols-[26rem_minmax(0,1fr)]'}`}>
        <section
          className={`${view === 'chat' ? 'block' : 'hidden'} h-full min-h-0 ${stage ? `lg:glass lg:ornate lg:absolute lg:bottom-4 lg:left-4 lg:top-4 lg:z-30 lg:w-[25rem] lg:overflow-hidden lg:rounded-3xl lg:shadow-2xl ${chatOpen ? 'lg:block' : 'lg:hidden'}` : 'lg:block lg:border-r'}`}
          aria-label={t('workspace.chat')}
        >
          <BuildPanel
            key={page.project.id}
            projectId={page.project.id}
            autostart={start === 1}
            onOpenPreview={() => setView('preview')}
            initial={{
              builds: page.builds, events: page.events, balance: page.balance, costs: page.costs, canBuild: page.canBuild,
              aiReady: page.aiReady, dbReady: page.dbReady, hasVersion,
              messages: page.messages, chatReady: page.chatReady, idea: page.project.idea,
            }}
          />
        </section>

        <section className={`${view === 'chat' ? 'hidden' : 'flex'} relative h-full min-h-0 flex-col transition-[padding] duration-300 lg:flex ${stage ? `lg:absolute lg:inset-0 ${chatOpen ? 'lg:pl-[26.5rem]' : ''}` : ''}`}>
          {/* Wide screens: the choice between preview and code lives here; phones use the bottom bar. */}
          <div role="tablist" aria-label={t('workspace.tabs')} className="hidden shrink-0 items-center gap-1 border-b px-3 py-2 lg:flex">
            {(['preview', 'code'] as const).filter((id) => id === 'preview' || hasVersion).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={right === id}
                onClick={() => setView(id)}
                className={`min-h-9 rounded-md px-3 text-sm font-medium ${right === id ? 'bg-accent-subtle text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {t(id === 'preview' ? 'workspace.preview' : 'workspace.code')}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-1">
              {!chatOpen && stage && (
                <button type="button" onClick={() => setChatOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-full border border-white/15 px-3 text-xs text-muted-foreground hover:text-foreground">
                  <Orb /> {t('chat.show')}
                </button>
              )}
              {stage && chatOpen && (
                <button type="button" onClick={() => setChatOpen(false)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-xs text-muted-foreground hover:text-foreground">
                  <MessageSquare aria-hidden className="size-3.5" /> {t('chat.hide')}
                </button>
              )}
              <button type="button" onClick={() => chooseStage(!stage)} aria-pressed={stage} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-xs text-muted-foreground hover:text-foreground">
                {stage ? <PanelLeft aria-hidden className="size-3.5" /> : <PanelsTopLeft aria-hidden className="size-3.5" />}
                {t(stage ? 'workspace.split' : 'workspace.stage')}
              </button>
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {right === 'code' ? (
              <div className="px-4 pb-6">
                <CodeView projectName={page.project.name} versions={page.versions} />
              </div>
            ) : (
              <PreviewPane versionId={viewId ?? latest?.id} hasVersion={hasVersion} />
            )}
          </div>
          {latest && right === 'preview' && (
            <VersionTimeline versions={page.versions} currentId={viewId ?? latest.id} latestId={latest.id} onSelect={(id) => setViewId(id === latest.id ? null : id)} />
          )}
        </section>
      </main>

      <nav
        aria-label={t('workspace.tabs')}
        className="grid shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)] group-has-[textarea:focus]/ws:hidden lg:hidden"
        style={{ gridTemplateColumns: `repeat(${tabs.filter((x) => x.show).length}, minmax(0, 1fr))` }}
      >
        {tabs.filter((x) => x.show).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={view === id ? 'page' : undefined}
            onClick={() => setView(id)}
            className={`flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${view === id ? 'text-primary' : 'text-muted-foreground'}`}
          >
            <Icon aria-hidden className="size-5" />
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
