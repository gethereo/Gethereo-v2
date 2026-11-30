import { describe, expect, it } from 'vitest'
import { classifyIdea } from '../../src/lib/intent'

describe('classifyIdea', () => {
  it('keeps the button off while nothing meaningful is typed', () => {
    for (const t of ['', ' ', 'a']) expect(classifyIdea(t)).toBe('empty')
  })
  it('treats greetings and thanks as conversation, never as a project', () => {
    for (const t of ['Selamlar', 'selam', 'Merhaba!', 'merhaba nasılsın', 'hello', 'Hi there', 'teşekkürler', 'thanks', 'nasılsın'])
      expect(classifyIdea(t)).toBe('chat')
  })
  it('treats questions and idea requests as conversation', () => {
    for (const t of ['ne yapabilirsin', 'Neler yapabilirsin?', 'bana bir fikir ver', 'what can you do', 'How does the credit system work?', 'Bu kaç kredi tutar?'])
      expect(classifyIdea(t)).toBe('chat')
  })
  it('talks a single word or two through before building', () => {
    expect(classifyIdea('emlak')).toBe('chat')
    expect(classifyIdea('araç kiralama')).toBe('chat')
  })
  it('builds as soon as an idea is clear enough (three words or more)', () => {
    expect(classifyIdea('Bir emlak sitesi yapmak istiyorum')).toBe('build')
    expect(classifyIdea('a bakery website')).toBe('build')
    expect(classifyIdea('Diş kliniği randevu sitesi')).toBe('build')
  })
  it('lets a described app go to build', () => {
    expect(classifyIdea('Stripe entegrasyonlu çok kiracılı abonelik ve faturalandırma paneli')).toBe('build')
    expect(classifyIdea('A booking site for a salon with a price list and a contact form')).toBe('build')
  })
})
