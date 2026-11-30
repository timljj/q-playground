// With the cap lowered to 10 items, every builtin that can build a result bigger than its inputs must raise
// 'wsfull before allocating, so the test itself never allocates anything large.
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
  it('raze counts the flattened length', () => {
    expect(q('count raze 4#enlist til 4')).toBe("'wsfull")
    expect(q('count raze 3#enlist til 3')).toBe('9')
  })
  it('reshape checks the total size', () => {
    expect(q('3 4#til 5')).toBe("'wsfull")
    expect(q('2 3#til 5')).not.toBe("'wsfull")
  })
  it('reshape checks every level, even when the last is empty', () => {
    expect(q('100 0#1')).toBe("'wsfull")
  })
  it('deal and roll check their count and the pool size', () => {
    expect(q('-3?1000000')).toBe("'wsfull")
    expect(q('11?5')).toBe("'wsfull")
  })
  it('a counted iteration checks its step count', () => {
    expect(q('{x+1}\\[11;0]')).toBe("'wsfull")
    expect(q('{x+1}\\[3;0]')).toBe('0 1 2 3')
  })
  it('where checks the total of its counts', () => {
    expect(q('count where 6 6')).toBe("'wsfull")
  })
  it('til checks its argument', () => {
    expect(q('til 11')).toBe("'wsfull")
  })
})
