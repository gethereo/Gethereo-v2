import { getSupabase } from './lib/supabase'

export default function App() {
  const connected = getSupabase() !== null
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-bold tracking-tight">My app</h1>
      <p className="text-slate-600">This project was set up with React, TypeScript, Vite, Tailwind and Supabase.</p>
      <p className="text-sm text-slate-500">
        {connected ? 'Supabase is connected.' : 'Supabase is not configured yet. Copy .env.example to .env and fill it in.'}
      </p>
    </main>
  )
}
