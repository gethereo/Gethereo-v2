import { ArrowUp, Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocale, useT } from '~/i18n/context'
import { appendDictation, speechSupported, startDictation, type Dictation } from '~/lib/speech'
import { cn } from '~/lib/utils'

type Props = {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  sending: boolean
  error: string | null
  chips: string[]
}

/** Floating prompt dock: quick chips above, a translucent capsule with an auto-growing field, mic and send. */
export function PromptDock({ value, onChange, onSend, sending, error, chips }: Props) {
  const t = useT()
  const locale = useLocale()
  const ref = useRef<HTMLTextAreaElement>(null)
  const dictation = useRef<Dictation | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  const [micOk, setMicOk] = useState(false)
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)

  useEffect(() => setMicOk(speechSupported()), [])
  useEffect(() => () => dictation.current?.stop(), [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  function toggleMic() {
    setMicError(null)
    if (listening) {
      dictation.current?.stop()
      return
    }
    const d = startDictation({
      locale,
      onFinal: (phrase) => onChange(appendDictation(valueRef.current, phrase)),
      onEnd: () => {
        setListening(false)
        dictation.current = null
      },
      onError: (code) => setMicError(code === 'not-allowed' || code === 'service-not-allowed' ? t('dock.mic.denied') : t('dock.mic.error')),
    })
    if (d) {
      dictation.current = d
      setListening(true)
    }
  }

  const empty = value.trim().length < 1
  return (
    <div className="shrink-0 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1.5">
      {(error || micError) && (
        <p role="alert" className="mb-2 rounded-lg border border-danger/30 bg-danger-subtle px-3 py-2 text-sm text-danger">{error ?? micError}</p>
      )}
      <div className="mb-2 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]" aria-label={t('dock.chips')} role="group">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              onChange(appendDictation(value, c))
              ref.current?.focus()
            }}
            className="num inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-white/10 bg-card/60 px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {c}
          </button>
        ))}
      </div>
      <div className="studio-panel flex items-end gap-1.5 rounded-xl p-1.5 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/40">
        <span aria-hidden className="num select-none self-start pl-2.5 pt-2.5 text-sm text-primary">›</span>
        <label htmlFor="chat-input" className="sr-only">{t('chat.label')}</label>
        <textarea
          ref={ref}
          id="chat-input"
          rows={1}
          value={value}
          maxLength={2000}
          placeholder={t('chat.placeholder')}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              onSend()
            }
          }}
          className="num max-h-40 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2 text-sm outline-none placeholder:text-muted-foreground"
        />
        {micOk && (
          <button
            type="button"
            onClick={toggleMic}
            aria-pressed={listening}
            aria-label={listening ? t('dock.mic.stop') : t('dock.mic.start')}
            className={cn(
              'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              listening && 'bg-danger-subtle text-danger',
            )}
          >
            {listening ? <Square aria-hidden className="size-4 fill-current" /> : <Mic aria-hidden className="size-5" />}
          </button>
        )}
        <button
          type="button"
          aria-label={t('chat.send')}
          aria-busy={sending}
          disabled={sending || empty}
          onClick={onSend}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 border-t-white/25 bg-btn text-white transition-colors hover:bg-btn-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
        >
          <ArrowUp aria-hidden className="size-5" />
        </button>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-muted-foreground">{t('chat.free')}</p>
    </div>
  )
}
