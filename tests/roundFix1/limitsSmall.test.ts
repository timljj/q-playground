// With the cap lowered to 10 items, builtins that build big results must raise 'wsfull
// (checked before they allocate) without the test allocating anything large.
import { describe, expect, it, vi } from 'vitest'
import { q } from '../helpers'

vi.mock('../../src/q/limits', async () => {
  const { QError } = await import('../../src/q/errors')
  return {
    MAX_LIST_LENGTH: 10,
    checkLength: (length: number): void => {
      if (length > 10) throw new QError('wsfull')
    },
  }
})

describe('small cap', () => {
  it('cross', () => {
    expect(q('(til 5) cross til 5')).toBe("'wsfull")
    expect(q('(til 3) cross til 3')).not.toBe("'wsfull")
  })
  it('join with ,', () => {
    expect(q('(til 6),til 6')).toBe("'wsfull")
    expect(q('(til 5),til 5')).not.toBe("'wsfull")
  })
  it('take with #', () => {
    expect(q('11#1')).toBe("'wsfull")
  })
  it('each over a table result stays within the cap of its input', () => {
    expect(q('count each ([] a:1 2; b:3 4)')).toBe('2 2')
  })
})
