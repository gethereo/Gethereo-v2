import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronRight, FolderOpen, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Header } from '~/components/app/Header'
import { IdeaStarter } from '~/components/app/IdeaStarter'
import { PageSkeleton } from '~/components/app/Skeleton'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { useToast } from '~/components/ui/toast'
import { useLocale, useT } from '~/i18n/context'
import { clearDraft, takeDraft } from '~/lib/draft'
import { formatDate } from '~/lib/format'
import { filterProjects } from '~/lib/project'
import { archiveProject, createProject, getBalance, listProjects } from '~/server/projects'

export const Route = createFileRoute('/projects/')({
  beforeLoad: ({ context }) => {
    if (!context.session.user) throw redirect({ to: '/login' })
  },
  loader: async () => {
    const [projects, balance] = await Promise.all([listProjects(), getBalance()])
    return { projects, balance }
  },
  pendingComponent: () => <PageSkeleton />,
  component: Projects,
})

function Projects() {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const navigate = useNavigate()
  const { projects, balance } = Route.useLoaderData()
  const [idea, setIdea] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const notify = useToast()
  const shown = filterProjects(projects, query, locale)

  useEffect(() => {
    setIdea((current) => current || takeDraft())
  }, [])

  async function onCreate(text: string) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await createProject({ data: { idea: text } })
      if (res.ok) {
        clearDraft()
        setIdea('')
        await navigate({ to: '/projects/$id', params: { id: res.id } })
      } else {
        setMessage(t(res.code === 'limit_reached' ? 'projects.new.limit' : 'projects.new.error'))
      }
    } catch {
      setMessage(t('projects.new.error'))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete(id: string) {
    setMessage(null)
    try {
      const res = await archiveProject({ data: { id } })
      if (res.ok) notify(t('toast.deleted'))
      else notify(t('projects.delete.error'), 'error')
      await router.invalidate()
    } catch {
      notify(t('projects.delete.error'), 'error')
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn balance={balance} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-6 sm:pt-10">
        <section className="group/hero studio-glow relative mx-auto max-w-2xl pt-2 text-center sm:pt-12">
          <h1 className="relative text-3xl font-semibold tracking-tight transition-all group-has-[textarea:focus]/hero:text-2xl sm:text-4xl">{t('home.title')}</h1>
          <p className="relative mt-2 text-muted-foreground group-has-[textarea:focus]/hero:hidden sm:group-has-[textarea:focus]/hero:block">{t('home.subtitle')}</p>
          <IdeaStarter idea={idea} setIdea={setIdea} busy={busy} message={message} onCreate={(text) => void onCreate(text)} />
        </section>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t('home.projects')}</h2>
          {projects.length >= 4 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('home.search')}
              placeholder={t('home.search')}
              className="h-10 w-full rounded-md border bg-card px-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-64"
            />
          )}
        </div>
        {shown.length === 0 && projects.length > 0 ? (
          <p role="status" className="mt-3 rounded-md bg-surface-subtle p-4 text-sm text-muted-foreground">{t('home.search.none')}</p>
        ) : projects.length === 0 ? (
          <Card className="mt-3">
            <CardHeader className="items-center text-center">
              <FolderOpen aria-hidden className="size-10 text-muted-foreground" />
              <CardTitle>{t('projects.empty.title')}</CardTitle>
              <CardDescription>{t('home.empty')}</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {shown.map((p) => (
              <li key={p.id}>
                <Card className="relative h-full transition-colors hover:border-primary/40 focus-within:border-primary/40">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-3 break-words">
                      <Link
                        to="/projects/$id"
                        params={{ id: p.id }}
                        aria-label={`${t('projects.open')}: ${p.name}`}
                        className="min-w-0 break-words after:absolute after:inset-0 after:content-['']"
                      >
                        {p.name}
                      </Link>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                    </CardTitle>
                    <CardDescription className="line-clamp-2 break-words">{p.idea}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      {p.current_version_id && (
                        <ul className="mb-1.5 flex flex-wrap gap-1" aria-label={t('project.stack')}>
                          {(['react', 'tailwind', 'ts', 'vite'] as const).map((k) => (
                            <li key={k} className="rounded-md border bg-surface-subtle px-1.5 py-0.5 text-[10px] text-muted-foreground">{t(`project.stack.${k}`)}</li>
                          ))}
                        </ul>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {t('projects.created')} {formatDate(p.created_at, locale)}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="relative z-10 text-muted-foreground hover:text-danger"
                      aria-label={`${t('projects.delete')}: ${p.name}`}
                      onClick={() => void onDelete(p.id)}
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
