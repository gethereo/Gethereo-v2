import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '~/components/app/LegalPage'

export const Route = createFileRoute('/privacy')({ component: PrivacyPage })

function PrivacyPage() {
  const { session } = Route.useRouteContext()
  return <LegalPage doc="privacy" signedIn={Boolean(session.user)} />
}
