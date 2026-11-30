import { Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '~/components/ui/button'
import { Label } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import { classifyIdea } from '~/lib/intent'
import { PRICES } from '~/lib/prices'
import { useTypedPlaceholder } from '~/lib/use-typed-placeholder'
import { cn } from '~/lib/utils'
import { ideaChat } from '~/server/idea-chat'

type Turn = { role: 'user' | 'assistant'; content: string }
type Props = {
  idea: string
  setIdea: (v: string) => void
  busy: boolean
  message: string | null
  /** Creates the project from this text. Only ever called by a button press. */
  onCreate: (text: string, start: boolean) => void
}

/** The start screen: one studio field, idea pills that type themselves in, and a button that knows chat from build. */
export function IdeaStarter({ idea, setIdea, busy, message, onCreate }: Props) {
  const t = useT()
  const [thread, setThread] = useState<Turn[]>([])
  const [options, setOptions] = useState<string[]>([])
  const [brief, setBrief] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [idea])

  const [focused, setFocused] = useState(false)
  const placeholder = useTypedPlaceholder([t('hint.1'), t('hint.2'), t('hint.3')], !focused && idea === '' && thread.length === 0)
  const intent = classifyIdea(idea)
  const inConversation = thread.length > 0
  const mode: 'chat' | 'build' | 'ready' = brief ? 'ready' : inConversation || intent === 'chat' ? 'chat' : 'build'
  const disabled = busy || asking || (mode === 'ready' ? false : intent === 'empty')

  async function talk(text: string) {
    const clean = text.trim()
    if (!clean) return
    setAsking(true)
    setChatError(null)
    setOptions([])
    const history = thread
    setThread([...history, { role: 'user', content: clean }])
    setIdea('')
    try {
      const res = await ideaChat({ data: { text: clean, history } })
      if (res.ok) {
        setThread((cur) => [...cur, { role: 'assistant', content: res.turn.reply }])
        setOptions(res.turn.options)
        setBrief(res.turn.brief)
      } else {
        setChatError(t(res.code === 'rate_limited' || res.code === 'rate_unavailable' ? 'starter.rate' : res.code === 'not_available' ? 'starter.unavailable' : 'starter.error'))
      }
    } catch {
      setChatError(t('starter.error'))
    } finally {
      setAsking(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (disabled) return
    if (mode === 'ready') onCreate(brief ?? idea, true)
    else if (mode === 'chat') void talk(idea)
    else onCreate(idea.trim(), true)
  }

  // the cost is on the button: pressing it starts the build
  const label = mode === 'chat' ? t('starter.chat') : `${t(mode === 'ready' ? 'starter.buildReady' : 'starter.build')} · ${PRICES.create} ${t('build.unit')}`

  return (
    <form
      onSubmit={onSubmit}
      // Pressing a button must not take focus from the field: the heading shrinks while the keyboard is open, and a
      // blur would move the button away between press and release, so the tap would miss.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault()
      }}
      className="relative mt-8 text-left"
    >
      {inConversation && (
        <ul className="mb-3 flex flex-col gap-2" aria-live="polite" data-testid="idea-thread">
          {thread.map((m, i) => (
            <li
              key={i}
              className={cn(
                'max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm',
                m.role === 'user' ? 'ml-auto bg-primary text-primary-foreground' : 'studio-panel',
              )}
            >
              <span className="sr-only">{t(m.role === 'user' ? 'starter.you' : 'starter.assistant')}: </span>
              {m.content}
            </li>
          ))}
          {asking && <li className="studio-panel max-w-[60%] rounded-2xl px-3.5 py-2 text-sm text-muted-foreground">{t('starter.thinking')}</li>}
        </ul>
      )}
      {options.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('starter.options')}>
          {options.map((o) => (
            <button
              key={o}
              type="button"
              disabled={asking}
              onClick={() => void talk(o)}
              className="min-h-10 rounded-full border border-primary/40 bg-accent-subtle px-4 text-sm text-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {o}
            </button>
          ))}
        </div>
      )}
      <div className="studio-panel rounded-3xl p-2 focus-within:ring-2 focus-within:ring-ring">
        <Label htmlFor="new-idea" className="sr-only">{t('idea.label')}</Label>
        <textarea
          ref={field}
          id="new-idea"
          rows={inConversation ? 2 : 3}
          maxLength={2000}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="max-h-56 w-full resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center justify-end gap-3 px-1 pb-1">
          {idea.length >= 1800 && <span className="num mr-auto pl-2 text-[11px] text-muted-foreground/70">{idea.length}/2000</span>}
          <Button
            type="submit"
            variant={mode === 'chat' ? 'outline' : 'default'}
            className={cn('rounded-full', mode === 'chat' && 'border-primary/50 text-primary hover:bg-accent-subtle')}
            disabled={disabled}
            aria-busy={busy || asking}
          >
            {mode === 'chat' && <Sparkles aria-hidden className="size-4" />}
            {label}
          </Button>
        </div>
      </div>
      {(message || chatError) && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{message ?? chatError}</p>
      )}
      {mode === 'chat' && inConversation && idea.trim().length >= 3 && (
        <button type="button" disabled={busy} onClick={() => onCreate(idea.trim(), false)} className="mt-2 w-full text-center text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
          {t('starter.anyway')}
        </button>
      )}
      <p className="mt-2 text-center text-[11px] text-muted-foreground">{t('starter.chat.note')}</p>
    </form>
  )
}
