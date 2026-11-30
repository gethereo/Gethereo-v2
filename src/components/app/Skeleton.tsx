import { Header } from './Header'

function Bar({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted motion-reduce:animate-none ${className}`} />
}

/** Shown while a page loads: the same frame as the real page, so nothing jumps when it arrives. */
export function PageSkeleton({ signedIn = true }: { signedIn?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true" aria-live="polite">
      <Header signedIn={signedIn} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4">
        <Bar className="h-7 w-2/3" />
        <Bar className="mt-6 h-32 w-full" />
        <Bar className="mt-4 h-24 w-full" />
        <Bar className="mt-4 h-24 w-full" />
      </main>
    </div>
  )
}
