import { describe, expect, it } from 'vitest'
import { whatsappShare } from '../../src/lib/share'

describe('whatsappShare', () => {
  it('puts the encoded address in a wa.me link', () => {
    expect(whatsappShare('https://beta.gethereo.com/s/a-b')).toBe('https://wa.me/?text=https%3A%2F%2Fbeta.gethereo.com%2Fs%2Fa-b')
  })
})
