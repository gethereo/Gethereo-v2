import { ArrowUp, FileText, Mic, Paperclip, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocale, useT } from '~/i18n/context'
import type { Attachment } from '~/lib/attachments'
import { appendDictation, speechSupported, startDictation, type Dictation } from '~/lib/speech'
import { cn } from '~/lib/utils'

type Props = {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  sending: boolean
  error: string | null
  chips: string[]
  attachments?: Attachment[]
  onAttach?: (files: File[]) => void
  onRemoveAttachment?: (id: string) => void
  attachError?: string | null
  /** While the assistant is thinking the send button becomes "stop". */
  onCancel?: () => void
}

/** Floating prompt dock: quick chips above, a translucent capsule with an auto-growing field, mic and send. */
export function PromptDock({ value, onChange, onSend, sending, error, chips, attachments = [], onAttach, onRemoveAttachment, attachError, onCancel }: Props) {
  const t = useT()
  const locale = useLocale()
  const ref = useRef<HTMLTextAreaElement>(null)
  const dictation = useRef<Dictation | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  const [micOk, setMicOk] = useState(false)
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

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

  const empty = value.trim().length < 1 && attachments.length === 0
  return (
    <div
      className="shrink-0 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1.5"
      onDragOver={(e) => {
        if (!onAttach) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!onAttach) return
        e.preventDefault()
        setDragging(false)
        onAttach([...e.dataTransfer.files])
      }}
    >
      {(error || micError) && (
        <p role="alert" className="mb-2 rounded-lg border border-danger/30 bg-danger-subtle px-3 py-2 text-sm text-danger">{error ?? micError}</p>
      )}
      {attachError && <p role="alert" className="mb-2 rounded-lg border border-danger/30 bg-danger-subtle px-3 py-2 text-sm text-danger">{attachError}</p>}
      {attachments.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label={t('attach.list')}>
          {attachments.map((a) => (
            <li key={a.id} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-white/10 bg-card/70 py-1 pl-1.5 pr-1 text-xs">
              {a.kind === 'image' ? <img src={a.dataUrl} alt="" className="size-7 rounded object-cover" /> : <FileText aria-hidden className="size-4 text-muted-foreground" />}
              <span className="max-w-40 truncate">{a.name}</span>
              <button type="button" aria-label={`${t('attach.remove')}: ${a.name}`} onClick={() => onRemoveAttachment?.(a.id)} className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:text-foreground">
                <X aria-hidden className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mb-2 flex w-full max-w-full touch-pan-x gap-2 overflow-x-auto overscroll-x-contain pb-0.5 [scrollbar-width:none]" aria-label={t('dock.chips')} role="group">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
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
      <div className={cn('studio-panel flex items-end gap-1.5 rounded-xl p-1.5 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/40', dragging && 'border-primary ring-2 ring-primary/50')}>
        {onAttach && (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,text/markdown,text/csv,application/json,.md,.csv,.txt,.json,.pdf"
              onChange={(e) => {
                onAttach([...(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              aria-label={t('attach.add')}
              title={t('attach.hint')}
              onClick={() => fileInput.current?.click()}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Paperclip aria-hidden className="size-5" />
            </button>
          </>
        )}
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
          className="num max-h-40 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2 text-[16px] outline-none placeholder:text-muted-foreground md:text-sm"
        />
        {micOk && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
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
        {sending && onCancel ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            aria-label={t('chat.stop')}
            onClick={onCancel}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-secondary text-foreground transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Square aria-hidden className="size-4 fill-current" />
          </button>
        ) : (
        <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            aria-label={t('chat.send')}
            aria-busy={sending}
            disabled={sending || empty}
            onClick={onSend}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-white/10 border-t-white/25 bg-btn text-white transition-colors hover:bg-btn-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <ArrowUp aria-hidden className="size-5" />
          </button>
        )}
      </div>
      <p className="mt-1.5 text-center text-[11px] text-muted-foreground">{t('chat.free')}</p>
    </div>
  )
}
