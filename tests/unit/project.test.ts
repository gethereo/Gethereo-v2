import { describe, expect, it } from 'vitest'
import { nameFromIdea } from '../../src/lib/project'

describe('nameFromIdea', () => {
  it('uses the first line, collapsed', () => {
    expect(nameFromIdea('  A   booking site\nwith more text')).toBe('A booking site')
  })
  it('shortens long names to 60 characters', () => {
    const n = nameFromIdea('x'.repeat(200))
    expect(n.length).toBeLessThanOrEqual(60)
    expect(n.endsWith('…')).toBe(true)
  })
  it('never returns an empty name', () => {
    expect(nameFromIdea('   ')).toBe('Untitled')
  })
})

import { filterProjects } from '../../src/lib/project'
import { MAX_TOASTS, autoDismisses, toastReducer } from '../../src/lib/toast'
import { toneForStatus } from '../../src/components/ui/badge'

describe('filterProjects', () => {
  const list = [{ name: 'Dog Shop', idea: 'grooming' }, { name: 'Budget', idea: 'monthly charts' }, { name: 'İstanbul rehberi', idea: 'city guide' }]
  it('keeps everything for an empty query', () => {
    expect(filterProjects(list, '  ')).toHaveLength(3)
  })
  it('searches name and idea, ignoring case', () => {
    expect(filterProjects(list, 'DOG').map((p) => p.name)).toEqual(['Dog Shop'])
    expect(filterProjects(list, 'charts').map((p) => p.name)).toEqual(['Budget'])
  })
  it('understands Turkish capital I', () => {
    expect(filterProjects(list, 'istanbul', 'tr').map((p) => p.name)).toEqual(['İstanbul rehberi'])
  })
  it('returns nothing when nothing matches', () => {
    expect(filterProjects(list, 'zzz')).toEqual([])
  })
})

describe('toasts', () => {
  it('shows the newest first and at most two', () => {
    let s = toastReducer([], { type: 'add', toast: { id: 1, title: 'a', tone: 'success' } })
    s = toastReducer(s, { type: 'add', toast: { id: 2, title: 'b', tone: 'info' } })
    s = toastReducer(s, { type: 'add', toast: { id: 3, title: 'c', tone: 'error' } })
    expect(s.map((t) => t.id)).toEqual([3, 2])
    expect(s).toHaveLength(MAX_TOASTS)
  })
  it('dismisses by id and ignores unknown ids', () => {
    const s = [{ id: 1, title: 'a', tone: 'success' as const }]
    expect(toastReducer(s, { type: 'dismiss', id: 1 })).toEqual([])
    expect(toastReducer(s, { type: 'dismiss', id: 9 })).toEqual(s)
  })
  it('errors wait for the user, the rest goes away by itself', () => {
    expect(autoDismisses('error')).toBe(false)
    expect(autoDismisses('success')).toBe(true)
    expect(autoDismisses('info')).toBe(true)
  })
})

describe('status badge tones', () => {
  it('follows the design mapping', () => {
    expect(toneForStatus('succeeded')).toBe('success')
    expect(toneForStatus('failed')).toBe('danger')
    expect(toneForStatus('fixing')).toBe('warning')
    expect(toneForStatus('timed_out')).toBe('warning')
    expect(toneForStatus('checking')).toBe('accent')
    expect(toneForStatus('stopped')).toBe('neutral')
    expect(toneForStatus('queued')).toBe('neutral')
  })
})

import { filterByStatus } from '../../src/lib/project'
describe('filterByStatus', () => {
  const list = [{ id: 'a', current_version_id: 'v1' }, { id: 'b', current_version_id: null }]
  it('keeps all, built or draft projects', () => {
    expect(filterByStatus(list, 'all')).toHaveLength(2)
    expect(filterByStatus(list, 'built').map((p) => p.id)).toEqual(['a'])
    expect(filterByStatus(list, 'draft').map((p) => p.id)).toEqual(['b'])
  })
})
