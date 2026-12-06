import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocale, useT } from '~/i18n/context'
import { appendDictation, speechSupported, startDictation, type Dictation } from '~/lib/speech'

/** "Say your idea": the browser listens and writes the words into the idea box. Only shown where the browser can do it. */
export function VoiceButton({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT()
  const locale = useLocale()
  const [ok, setOk] = useState(false)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dictation = useRef<Dictation | null>(null)
  const valueRef = useRef(value)
  valueRef.current = value
  useEffect(() => setOk(speechSupported()), [])
  useEffect(() => () => dictation.current?.stop(), [])
  if (!ok) return null
  function toggle() {
    setError(null)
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
      onError: (code) => setError(code === 'not-allowed' || code === 'service-not-allowed' ? t('dock.mic.denied') : t('dock.mic.error')),
    })
    if (d) {
      dictation.current = d
      setListening(true)
    }
  }
  return (
    <span className="ml-auto inline-flex flex-col items-end">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        aria-pressed={listening}
        className={`relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${listening ? 'border-danger/60 bg-danger-subtle text-danger' : 'border-white/15 text-muted-foreground hover:border-primary/50 hover:text-foreground'}`}
      >
        {listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-full border border-danger/50 motion-reduce:animate-none" />}
        {listening ? <Square aria-hidden className="size-3.5 fill-current" /> : <Mic aria-hidden className="size-4" />}
        {listening ? t('land.voice.stop') : t('land.voice.talk')}
      </button>
      {error && <span role="alert" className="mt-1 text-[11px] text-danger">{error}</span>}
    </span>
  )
}
