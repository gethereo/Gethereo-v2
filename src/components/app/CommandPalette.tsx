import { useNavigate, useRouter } from '@tanstack/react-router'
import { Command, CornerDownLeft } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LOCALES } from '~/i18n'
import { useLocale, useT } from '~/i18n/context'
import { filterPalette, type PaletteItem } from '~/lib/palette-commands'
import { signOut } from '~/server/auth'
import { setLocale } from '~/server/locale'
import { listProjects } from '~/server/projects'

type Entry = PaletteItem & { run: () => void | Promise<void>; group: string }

/**
 * Ctrl/⌘ + K from anywhere: jump to a page or one of your projects, start a new project, switch the language or sign
 * out, with the keyboard. Every entry does something real; projects are only listed when you are signed in.
 */
export function CommandPalette({ signedIn }: { signedIn: boolean }) {
  const t = useT()
  const locale = useLocale()
  const navigate = useNavigate()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([])
  const input = useRef<HTMLInputElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setActive(0)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      } else if (e.key === 'Escape') close()
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('gh:palette', onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('gh:palette', onOpen)
    }
  }, [close])

  useEffect(() => {
    if (!open) return
    input.current?.focus()
    if (signedIn) void listProjects().then((p) => setProjects(p.slice(0, 12).map((x) => ({ id: x.id, name: x.name })))).catch(() => undefined)
  }, [open, signedIn])

  const entries = useMemo<Entry[]>(() => {
    const go = (to: '/' | '/projects' | '/credits' | '/pricing' | '/privacy' | '/terms') => () => void navigate({ to })
    const base: Entry[] = [
      { id: 'home', group: t('palette.group.go'), label: t('palette.home'), run: go('/') },
      { id: 'pricing', group: t('palette.group.go'), label: t('nav.pricing'), run: go('/pricing') },
      { id: 'privacy', group: t('palette.group.go'), label: t('legal.privacy'), run: go('/privacy') },
      { id: 'terms', group: t('palette.group.go'), label: t('legal.terms'), run: go('/terms') },
      {
        id: 'lang',
        group: t('palette.group.do'),
        label: t('palette.language'),
        hint: LOCALES.join(' '),
        run: async () => {
          const next = LOCALES.find((l) => l !== locale) ?? locale
          await setLocale({ data: next })
          await router.invalidate()
        },
      },
    ]
    if (!signedIn) return base
    return [
      { id: 'new', group: t('palette.group.do'), label: t('palette.newproject'), hint: 'new', run: go('/projects') },
      { id: 'projects', group: t('palette.group.go'), label: t('nav.projects'), run: go('/projects') },
      { id: 'credits', group: t('palette.group.go'), label: t('nav.credits'), hint: 'kredi credits', run: go('/credits') },
      ...projects.map((p): Entry => ({ id: `p-${p.id}`, group: t('palette.group.projects'), label: p.name, run: () => void navigate({ to: '/projects/$id', params: { id: p.id } }) })),
      ...base,
      {
        id: 'logout',
        group: t('palette.group.do'),
        label: t('nav.logout'),
        run: async () => {
          await signOut()
          await navigate({ to: '/login' })
          await router.invalidate()
        },
      },
    ]
  }, [t, locale, signedIn, projects, navigate, router])

  const shown = useMemo(() => filterPalette(entries, query), [entries, query])
  useEffect(() => setActive(0), [query])
  if (!open) return null

  const run = (e: Entry | undefined) => {
    if (!e) return
    close()
    void e.run()
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 px-4 pt-[14vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t('palette.title')} onMouseDown={close}>
      <div className="glass ornate w-full max-w-lg overflow-hidden rounded-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Command aria-hidden className="size-4 text-primary" />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((a) => Math.min(shown.length - 1, a + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((a) => Math.max(0, a - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                run(shown[active])
              }
            }}
            placeholder={t('palette.placeholder')}
            aria-label={t('palette.placeholder')}
            aria-controls="palette-list"
            className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          <kbd className="num rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-muted-foreground">esc</kbd>
        </div>
        <ul id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t('palette.empty')}</li>}
          {shown.map((e, i) => (
            <li key={e.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseMove={() => setActive(i)}
                onClick={() => run(e)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${i === active ? 'bg-primary/15 text-foreground' : 'text-muted-foreground'}`}
              >
                <span className="min-w-0 flex-1 truncate">{e.label}</span>
                <span className="eyebrow !text-[0.6rem]">{e.group}</span>
                {i === active && <CornerDownLeft aria-hidden className="size-3.5 text-primary" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
