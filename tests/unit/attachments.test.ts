import { describe, expect, it } from 'vitest'
import { DOC_CHARS, clipText, kindOf } from '../../src/lib/attachments'

describe('attachments', () => {
  it('tells pictures, PDFs and text files apart, and refuses the rest', () => {
    expect(kindOf({ name: 'a.PNG', type: 'image/png' })).toBe('image')
    expect(kindOf({ name: 'shot.jpeg', type: '' })).toBe('image')
    expect(kindOf({ name: 'plan.pdf', type: 'application/pdf' })).toBe('pdf')
    expect(kindOf({ name: 'menu.csv', type: 'text/csv' })).toBe('text')
    expect(kindOf({ name: 'notes.md', type: '' })).toBe('text')
    expect(kindOf({ name: 'run.exe', type: 'application/octet-stream' })).toBeNull()
    expect(kindOf({ name: 'logo.svg', type: 'image/svg+xml' })).toBeNull()
  })
  it('tidies and cuts document text', () => {
    expect(clipText('a   b\r\n\n\n\nc')).toBe('a b\n\nc')
    expect(clipText('x'.repeat(DOC_CHARS + 500)).length).toBe(DOC_CHARS)
  })
})
