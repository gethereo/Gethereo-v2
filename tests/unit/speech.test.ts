import { describe, expect, it } from 'vitest'
import { appendDictation, getSpeechCtor, speechLang, speechSupported, startDictation } from '../../src/lib/speech'

class FakeRec {
  static last: FakeRec
  lang = ''
  continuous = true
  interimResults = true
  onresult: ((e: never) => void) | null = null
  onend: (() => void) | null = null
  onerror: ((e: { error?: string }) => void) | null = null
  started = false
  constructor() { FakeRec.last = this }
  start() { this.started = true }
  stop() { this.onend?.() }
}

describe('speech', () => {
  it('is unsupported without the API and never throws', () => {
    expect(speechSupported({})).toBe(false)
    expect(getSpeechCtor(undefined)).toBeNull()
    expect(startDictation({ locale: 'en', onFinal() {}, onEnd() {}, onError() {} }, {})).toBeNull()
  })
  it('finds the prefixed constructor', () => {
    expect(speechSupported({ webkitSpeechRecognition: FakeRec })).toBe(true)
  })
  it('maps locales', () => {
    expect(speechLang('tr')).toBe('tr-TR')
    expect(speechLang('en')).toBe('en-US')
  })
  it('appends dictation with one space', () => {
    expect(appendDictation('', ' hello ')).toBe('hello')
    expect(appendDictation('make it blue  ', 'and big')).toBe('make it blue and big')
    expect(appendDictation('x', '   ')).toBe('x')
  })
  it('delivers only final phrases and reports end/errors', () => {
    const got: string[] = []
    let ended = 0
    let err = ''
    const d = startDictation({ locale: 'tr', onFinal: (p) => got.push(p), onEnd: () => ended++, onError: (c) => (err = c) }, { SpeechRecognition: FakeRec })
    const r = FakeRec.last
    expect(r.started).toBe(true)
    expect(r.lang).toBe('tr-TR')
    expect(r.continuous).toBe(false)
    r.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'interim' }], { isFinal: false }), Object.assign([{ transcript: 'merhaba' }], { isFinal: true })] } as never)
    expect(got).toEqual(['merhaba'])
    r.onerror?.({ error: 'not-allowed' })
    expect(err).toBe('not-allowed')
    d?.stop()
    expect(ended).toBe(1)
  })
})
