import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronRight, FolderOpen } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Header } from '~/components/app/Header'
import { PageSkeleton } from '~/components/app/Skeleton'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Label, Textarea } from '~/components/ui/input'
import { useLocale, useT } from '~/i18n/context'
import { clearDraft, takeDraft } from '~/lib/draft'
import { formatDate } from '~/lib/format'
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
      if (!res.ok) setMessage(t('projects.archive.error'))
      await router.invalidate()
    } catch {
      setMessage(t('projects.archive.error'))
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn balance={balance} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
        <h1 className="text-2xl font-bold tracking-tight">{t('projects.title')}</h1>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>{t('projects.new.title')}</CardTitle>
            <CardDescription>{t('projects.new.free')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void onCreate(e)} className="flex flex-col gap-3">
              <Label htmlFor="new-idea" className="sr-only">
                {t('idea.label')}
              </Label>
              <Textarea
                id="new-idea"
                required
                minLength={3}
                maxLength={2000}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder={t('projects.new.placeholder')}
              />
              <div className="num self-end text-xs text-muted-foreground">{idea.length} / 2000</div>
              {message && (
                <p role="alert" className="rounded-md bg-danger-subtle p-3 text-sm text-danger">
                  {message}
                </p>
              )}
              <Button type="submit" size="lg" disabled={busy || idea.trim().length < 3} aria-busy={busy}>
                {t('projects.new.submit')}
              </Button>
            </form>
          </CardContent>
        </Card>

        <h2 className="mt-10 text-lg font-semibold">{t('projects.list.title')}</h2>
        {projects.length === 0 ? (
          <Card className="mt-3">
            <CardHeader className="items-center text-center">
              <FolderOpen aria-hidden className="size-10 text-muted-foreground" />
              <CardTitle>{t('projects.empty.title')}</CardTitle>
              <CardDescription>{t('projects.empty.body')}</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {projects.map((p) => (
              <li key={p.id}>
                <Card className="relative transition-colors hover:border-primary/40 focus-within:border-primary/40">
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
