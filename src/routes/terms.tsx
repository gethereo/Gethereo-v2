import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '~/components/app/LegalPage'

export const Route = createFileRoute('/terms')({ component: TermsPage })

function TermsPage() {
  const { session } = Route.useRouteContext()
  return <LegalPage doc="terms" signedIn={Boolean(session.user)} />
}
