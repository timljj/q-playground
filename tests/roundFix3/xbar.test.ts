// Fix round 3: a timespan width for xbar. https://code.kx.com/q/ref/xbar/ (domain and range table lists n xbar n)
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('xbar with a timespan width', () => {
  it('rounds a timespan down to a multiple of the width', () => {
    expect(q('0D00:00:05 xbar 0D00:00:12')).toBe('0D00:00:10.000000000')
    expect(q('type 0D00:00:05 xbar 0D00:00:12')).toBe('-16h')
  })
  it('works on a vector of timespans and keeps a null', () => {
    expect(q('0D00:01 xbar 0D00:00:30 0D00:01:30 0Nn')).toBe('0D00:00:00.000000000 0D00:01:00.000000000 0Nn')
  })
  it('rounds a timestamp down to the width', () => {
    expect(q('0D01 xbar 2024.01.01D10:30')).toBe('2024.01.01D10:00:00.000000000')
  })
  it('still takes integer widths on temporal types', () => {
    expect(q('5 xbar 11:03')).toBe('11:00')
  })
  it('rejects a timespan width with a plain number', () => {
    expect(q('0D00:00:05 xbar 12')).toBe("'type")
  })
})
