import { Link, createFileRoute } from '@tanstack/react-router'
import { FolderOpen } from 'lucide-react'
import { Header } from '~/components/app/Header'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { useT } from '~/i18n/context'

export const Route = createFileRoute('/projects/')({ component: Projects })

function Projects() {
  const t = useT()
  return (
    <div className="flex min-h-dvh flex-col">
      <Header showLogin={false} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{t('projects.title')}</h1>
          <Button asChild size="sm">
            <Link to="/">{t('projects.new')}</Link>
          </Button>
        </div>
        <Card className="mt-6">
          <CardHeader className="items-center text-center">
            <FolderOpen aria-hidden className="size-10 text-muted-foreground" />
            <CardTitle>{t('projects.empty.title')}</CardTitle>
            <CardDescription>{t('projects.empty.body')}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              <Link to="/">{t('projects.empty.cta')}</Link>
            </Button>
          </CardContent>
        </Card>
        <div className="mt-6 text-center">
          <Link to="/login" className="text-sm text-muted-foreground underline">
            {t('projects.logout')}
          </Link>
        </div>
      </main>
    </div>
  )
}
