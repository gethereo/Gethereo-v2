/** Browser speech-to-text (Web Speech API). Hidden when the browser does not offer it. */
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error?: string }) => void) | null
  start(): void
  stop(): void
}
type Ctor = new () => Recognition

export function getSpeechCtor(w: unknown = typeof window === 'undefined' ? undefined : window): Ctor | null {
  if (!w || typeof w !== 'object') return null
  const r = w as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return r.SpeechRecognition ?? r.webkitSpeechRecognition ?? null
}

export const speechSupported = (w?: unknown) => getSpeechCtor(w) !== null

export function speechLang(locale: string): string {
  return locale === 'tr' ? 'tr-TR' : 'en-US'
}

/** Appends a dictated phrase to existing text with exactly one space between them. */
export function appendDictation(base: string, phrase: string): string {
  const p = phrase.trim()
  if (!p) return base
  return base.trim() ? `${base.replace(/\s+$/, '')} ${p}` : p
}

export type Dictation = { stop: () => void }

/** Starts listening; calls onFinal for each finished phrase. Returns null when unsupported. */
export function startDictation(opts: { locale: string; onFinal: (phrase: string) => void; onEnd: () => void; onError: (code: string) => void }, w?: unknown): Dictation | null {
  const C = getSpeechCtor(w)
  if (!C) return null
  const rec = new C()
  rec.lang = speechLang(opts.locale)
  rec.continuous = false
  rec.interimResults = false
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i]
      if (!r) continue
      if (r.isFinal && r[0]) opts.onFinal(r[0].transcript)
    }
  }
  rec.onerror = (e) => opts.onError(e.error ?? 'error')
  rec.onend = () => opts.onEnd()
  rec.start()
  return { stop: () => rec.stop() }
}
