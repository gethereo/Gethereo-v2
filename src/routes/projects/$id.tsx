import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { Header } from '~/components/app/Header'
import { BuildPanel } from '~/components/app/BuildPanel'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { useLocale, useT } from '~/i18n/context'
import { formatDate } from '~/lib/format'
import { getProjectPage } from '~/server/builds'

export const Route = createFileRoute('/projects/$id')({
  beforeLoad: ({ context }) => {
    if (!context.session.user) throw redirect({ to: '/login' })
  },
  loader: ({ params }) => getProjectPage({ data: { id: params.id } }),
  component: ProjectPage,
})

function ProjectPage() {
  const t = useT()
  const locale = useLocale()
  const page = Route.useLoaderData()

  return (
    <div className="flex min-h-dvh flex-col">
      <Header signedIn balance={page?.balance ?? null} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
        <Link to="/projects" className="text-sm text-muted-foreground underline">
          {t('project.back')}
        </Link>
        {!page ? (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>{t('project.notfound')}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">{t('project.notfound.body')}</CardContent>
          </Card>
        ) : (
          <>
            <h1 className="mt-2 break-words text-2xl font-bold tracking-tight">{page.project.name}</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('project.created')} {formatDate(page.project.createdAt, locale)}
            </p>
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="text-base">{t('project.idea')}</CardTitle>
              </CardHeader>
              <CardContent className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{page.project.idea}</CardContent>
            </Card>
            <BuildPanel
              key={page.project.id}
              projectId={page.project.id}
              initial={{ builds: page.builds, events: page.events, balance: page.balance, cost: page.cost, canBuild: page.canBuild }}
            />
          </>
        )}
      </main>
    </div>
  )
}
