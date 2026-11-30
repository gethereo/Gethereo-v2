import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronRight, FolderOpen } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { PageSkeleton } from '~/components/app/Skeleton'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Label } from '~/components/ui/input'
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

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const res = await createProject({ data: { idea } })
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

  async function onArchive(id: string) {
    setMessage(null)
    try {
      const res = await archiveProject({ data: { id } })
      if (res.ok) notify(t('toast.archived'))
      else notify(t('projects.archive.error'), 'error')
      await router.invalidate()
    } catch {
      notify(t('projects.archive.error'), 'error')
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn balance={balance} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-6 sm:pt-10">
        <section className="studio-glow relative mx-auto max-w-2xl pt-6 text-center sm:pt-12">
          <h1 className="relative text-3xl font-semibold tracking-tight sm:text-4xl">{t('home.title')}</h1>
          <p className="relative mt-2 text-muted-foreground">{t('home.subtitle')}</p>
          <form onSubmit={(e) => void onCreate(e)} className="relative mt-8 text-left">
            <div className="studio-panel rounded-3xl p-2 focus-within:ring-2 focus-within:ring-ring">
              <Label htmlFor="new-idea" className="sr-only">
                {t('idea.label')}
              </Label>
              <textarea
                id="new-idea"
                required
                minLength={3}
                maxLength={2000}
                rows={3}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder={t('projects.new.placeholder')}
                className="w-full resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground"
              />
              <div className="flex items-center justify-between gap-3 px-2 pb-1">
                <span className="num text-xs text-muted-foreground">{idea.length} / 2000</span>
                <Button type="submit" className="rounded-full" disabled={busy || idea.trim().length < 3} aria-busy={busy}>
                  {t('projects.new.submit')}
                </Button>
              </div>
            </div>
            {message && (
              <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">
                {message}
              </p>
            )}
          </form>
          <div className="mt-5 flex flex-wrap justify-center gap-2" aria-label={t('home.example')}>
            {(['home.example.1', 'home.example.2', 'home.example.3'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setIdea(t(k))}
                className="max-w-full truncate rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
              >
                {t(k)}
              </button>
            ))}
          </div>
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
                    <span className="text-xs text-muted-foreground">
                      {t('projects.created')} {formatDate(p.created_at, locale)}
                    </span>
                    <Button variant="ghost" size="sm" className="relative z-10" onClick={() => void onArchive(p.id)}>
                      {t('projects.archive')}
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
