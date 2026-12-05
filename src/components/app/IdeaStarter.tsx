import { ArrowUp } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Label } from '~/components/ui/input'
import { useT } from '~/i18n/context'
import { classifyIdea } from '~/lib/intent'
import { PRICES } from '~/lib/prices'
import { useTypedPlaceholder } from '~/lib/use-typed-placeholder'
import { cn } from '~/lib/utils'

type Props = {
  idea: string
  setIdea: (v: string) => void
  busy: boolean
  message: string | null
  /** Opens the workspace for this first message. `start` = begin the build right away (a described app). */
  onCreate: (text: string, start: boolean) => void
}

/**
 * The start screen's prompt box. Nothing is answered here: whatever is typed (a greeting or an idea) opens the
 * project workspace, where the conversation and the build happen. A described app starts its build at once and
 * says so (with the cost) on the button; anything else opens a chat.
 */
export function IdeaStarter({ idea, setIdea, busy, message, onCreate }: Props) {
  const t = useT()
  const field = useRef<HTMLTextAreaElement>(null)
  const [focused, setFocused] = useState(false)
  const placeholder = useTypedPlaceholder([t('hint.1'), t('hint.2'), t('hint.3')], !focused && idea === '')

  useEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [idea])

  const intent = classifyIdea(idea)
  const builds = intent === 'build'
  const disabled = busy || intent === 'empty'
  const label = builds ? `${t('starter.build')} · ${PRICES.create} ${t('build.unit')}` : t('starter.chat')

  function submit(e?: FormEvent) {
    e?.preventDefault()
    if (disabled) return
    onCreate(idea.trim(), builds)
  }

  return (
    <form onSubmit={submit} className="relative mt-8 text-left">
      <div className="studio-panel ornate rounded-3xl p-2 focus-within:ring-2 focus-within:ring-ring">
        <Label htmlFor="new-idea" className="sr-only">{t('idea.label')}</Label>
        <textarea
          ref={field}
          id="new-idea"
          rows={3}
          maxLength={2000}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends, Shift+Enter makes a new line
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
          }}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="max-h-56 w-full resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center justify-end gap-3 px-1 pb-1">
          {idea.length >= 1800 && <span className="num mr-auto pl-2 text-[11px] text-muted-foreground/70">{idea.length}/2000</span>}
          <button
            type="submit"
            disabled={disabled}
            aria-busy={busy}
            // keep the field focused while pressing, so the layout does not jump between press and release
            onMouseDown={(e) => e.preventDefault()}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
              builds ? 'bg-primary text-primary-foreground hover:opacity-90' : 'border border-primary/50 bg-transparent text-primary hover:bg-accent-subtle',
            )}
          >
            {label}
            <ArrowUp aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      {message && <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-subtle p-3 text-sm text-danger">{message}</p>}
    </form>
  )
}
