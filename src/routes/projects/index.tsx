import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router'
import { Copy, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Header } from '~/components/app/Header'
import { IdeaStarter } from '~/components/app/IdeaStarter'
import { PageSkeleton } from '~/components/app/Skeleton'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { Card, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Dialog } from '~/components/ui/dialog'
import { Input, Label } from '~/components/ui/input'
import { Menu } from '~/components/ui/menu'
import { ProjectThumb } from '~/components/app/ProjectThumb'
import { useToast } from '~/components/ui/toast'
import { useLocale, useT } from '~/i18n/context'
import { clearDraft, takeDraft } from '~/lib/draft'
import { classifyIdea } from '~/lib/intent'
import { relativeTime } from '~/lib/format'
import { filterByStatus, filterProjects, type ProjectFilter } from '~/lib/project'
import { archiveProject, createProject, duplicateProject, getBalance, listProjects, renameProject, type ProjectRow } from '~/server/projects'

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
  const [filter, setFilter] = useState<ProjectFilter>('all')
  const [renaming, setRenaming] = useState<ProjectRow | null>(null)
  const shown = filterByStatus(filterProjects(projects, query, locale), filter)

  // An idea typed on the landing page before signing in: a described app opens its studio straight away,
  // anything else (a greeting, a question, a short idea) is put in the box so it can be talked through.
  useEffect(() => {
    const draft = takeDraft().trim()
    if (!draft) return
    clearDraft()
    if (classifyIdea(draft) === 'build') void onCreate(draft, true)
    else setIdea((current) => current || draft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onCreate(text: string, start: boolean) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await createProject({ data: { idea: text } })
      if (res.ok) {
        clearDraft()
        setIdea('')
        await navigate({ to: '/projects/$id', params: { id: res.id }, search: start ? { start: 1 } : {} })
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

  async function onDuplicate(id: string) {
    try {
      const res = await duplicateProject({ data: { id } })
      if (res.ok) notify(t('toast.duplicated'))
      else notify(t(res.code === 'limit_reached' ? 'projects.new.limit' : 'projects.duplicate.error'), 'error')
      await router.invalidate()
    } catch {
      notify(t('projects.duplicate.error'), 'error')
    }
  }

  async function onRename(id: string, name: string) {
    try {
      const res = await renameProject({ data: { id, name } })
      if (res.ok) notify(t('toast.renamed'))
      else notify(t('projects.rename.error'), 'error')
      setRenaming(null)
      await router.invalidate()
    } catch {
      notify(t('projects.rename.error'), 'error')
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn balance={balance} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-6 sm:pt-10">
        <section className="group/hero studio-glow relative z-10 mx-auto max-w-2xl pt-2 text-center sm:pt-12">
          <h1 className="relative text-3xl font-semibold tracking-tight transition-all group-has-[textarea:focus]/hero:text-2xl sm:text-4xl">{t('home.title')}</h1>
          <p className="relative mt-2 text-muted-foreground group-has-[textarea:focus]/hero:hidden sm:group-has-[textarea:focus]/hero:block">{t('home.subtitle')}</p>
          <IdeaStarter idea={idea} setIdea={setIdea} busy={busy} message={message} onCreate={(text, start) => void onCreate(text, start)} />
        </section>

        <div className="relative z-0 mt-12 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-semibold">{t('home.projects')}</h2>
          <Button type="button" size="sm" className="rounded-full" onClick={() => document.getElementById('new-idea')?.focus({ preventScroll: false })}>
            <Plus aria-hidden className="size-4" />
            {t('projects.new')}
          </Button>
        </div>
        {projects.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('home.search')}
              placeholder={t('home.search')}
              className="h-10 min-w-0 flex-1 rounded-full border bg-card/60 px-4 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs"
            />
            <div role="group" aria-label={t('projects.filter')} className="flex gap-1.5">
              {(['all', 'built', 'draft'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`min-h-9 rounded-full border px-3.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filter === f ? 'border-primary/60 bg-accent-subtle text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {t(`projects.filter.${f}`)}
                </button>
              ))}
            </div>
          </div>
        )}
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
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => {
              const built = Boolean(p.current_version_id)
              return (
                <li key={p.id}>
                  <article className="studio-panel group relative h-full overflow-hidden rounded-2xl transition-colors focus-within:border-primary/50 hover:border-primary/40">
                    <ProjectThumb name={p.name} built={built} />
                    <div className="flex flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="min-w-0 break-words text-base font-semibold leading-snug">
                          <Link to="/projects/$id" params={{ id: p.id }} aria-label={`${t('projects.open')}: ${p.name}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                            {p.name}
                          </Link>
                        </h3>
                        <Menu
                          className="relative z-10 -mr-2 -mt-1.5"
                          label={`${t('projects.actions')}: ${p.name}`}
                          items={[
                            { label: t('projects.rename'), icon: <Pencil aria-hidden className="size-4" />, onSelect: () => setRenaming(p) },
                            { label: t('projects.duplicate'), icon: <Copy aria-hidden className="size-4" />, onSelect: () => void onDuplicate(p.id) },
                            { label: t('projects.delete'), icon: <Trash2 aria-hidden className="size-4" />, danger: true, onSelect: () => void onDelete(p.id) },
                          ]}
                        />
                      </div>
                      <p className="line-clamp-2 break-words text-sm text-muted-foreground">{p.idea}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge tone={built ? 'success' : 'neutral'}>{t(built ? 'projects.status.built' : 'projects.status.draft')}</Badge>
                        {built && <span className="rounded-md border bg-surface-subtle px-1.5 py-0.5 text-[10px]">{t('project.stack.react')}</span>}
                        <span className="ml-auto">{t('projects.updated')} {relativeTime(p.updated_at, locale)}</span>
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}
        <Dialog open={renaming !== null} onClose={() => setRenaming(null)} title={t('projects.rename')}>
          {renaming && <RenameForm key={renaming.id} initial={renaming.name} onCancel={() => setRenaming(null)} onSave={(name) => void onRename(renaming.id, name)} />}
        </Dialog>
      </main>
    </div>
  )
}

function RenameForm({ initial, onCancel, onSave }: { initial: string; onCancel: () => void; onSave: (name: string) => void }) {
  const t = useT()
  const [name, setName] = useState(initial)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave(name.trim())
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="rename-input">{t('projects.rename.label')}</Label>
        <Input id="rename-input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>{t('dialog.cancel')}</Button>
        <Button type="submit" disabled={name.trim().length < 1}>{t('projects.rename.save')}</Button>
      </div>
    </form>
  )
}
