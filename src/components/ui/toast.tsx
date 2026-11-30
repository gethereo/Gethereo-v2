import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, type ReactNode } from 'react'
import { useT } from '~/i18n/context'
import { TOAST_MS, autoDismisses, toastReducer, type ToastTone } from '~/lib/toast'

type Notify = (title: string, tone?: ToastTone) => void
const ToastContext = createContext<Notify>(() => undefined)

export function useToast(): Notify {
  return useContext(ToastContext)
}

/** Top on phones, bottom right on wide screens, two at most, announced politely to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useT()
  const [items, dispatch] = useReducer(toastReducer, [])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const notify = useCallback<Notify>((title, tone = 'success') => {
    const id = nextId.current++
    dispatch({ type: 'add', toast: { id, title, tone } })
    if (autoDismisses(tone)) {
      timers.current.set(id, setTimeout(() => dispatch({ type: 'dismiss', id }), TOAST_MS))
    }
  }, [])

  useEffect(() => {
    const map = timers.current
    return () => map.forEach((h) => clearTimeout(h))
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-auto sm:w-80">
        {items.map((it) => {
          const Icon = it.tone === 'success' ? CheckCircle2 : it.tone === 'error' ? XCircle : Info
          return (
            <div
              key={it.id}
              role={it.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex items-start gap-2 rounded-lg border bg-card p-3 text-sm shadow-lg"
            >
              <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${it.tone === 'success' ? 'text-success' : it.tone === 'error' ? 'text-danger' : 'text-primary'}`} />
              <p className="min-w-0 flex-1 break-words">{it.title}</p>
              <button
                type="button"
                aria-label={t('toast.close')}
                onClick={() => dispatch({ type: 'dismiss', id: it.id })}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
