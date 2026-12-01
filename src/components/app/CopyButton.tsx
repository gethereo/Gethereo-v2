import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from '~/i18n/context'

/** Copies a message to the clipboard; the icon turns into a check for two seconds. */
export function CopyButton({ text, className = '' }: { text: string; className?: string }) {
  const t = useT()
  const [done, setDone] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      aria-label={t(done ? 'chat.copied' : 'chat.copy')}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true)
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setDone(false), 2000)
        }).catch(() => undefined)
      }}
      className={`inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      {done ? <Check aria-hidden className="size-3.5 text-success" /> : <Copy aria-hidden className="size-3.5" />}
    </button>
  )
}
