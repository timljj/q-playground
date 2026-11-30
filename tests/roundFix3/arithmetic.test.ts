// Fix round 3: temporal add/subtract cells beyond the ones in final.verify.test.ts, and deltas range types.
// Matrices: https://code.kx.com/q/ref/add/ and https://code.kx.com/q/ref/subtract/
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('timestamp with a clock type', () => {
  it('adds a second to a timestamp', () => {
    expect(q('2024.01.01D00:00+00:00:30')).toBe('2024.01.01D00:00:30.000000000')
  })
  it('adds a timestamp to a minute (either order)', () => {
    expect(q('00:30+2024.01.01D00:00')).toBe('2024.01.01D00:30:00.000000000')
  })
  it('subtracts a second and a time from a timestamp', () => {
    expect(q('2024.01.01D01:00-00:00:30')).toBe('2024.01.01D00:59:30.000000000')
    expect(q('type 2024.01.01D01:00-00:00:00.500')).toBe('-12h')
  })
  it('keeps a null as a null', () => {
    expect(q('type 2024.01.01D00:00+0Nu')).toBe('-12h')
    expect(q('null 2024.01.01D00:00+0Nu')).toBe('1b')
  })
})

describe('timespan with a clock type', () => {
  it('adds and subtracts clock types, giving a timespan', () => {
    expect(q('0D01:00+00:30')).toBe('0D01:30:00.000000000')
    expect(q('0D01:00-00:30')).toBe('0D00:30:00.000000000')
    expect(q('type 0D01:00+00:00:01')).toBe('-16h')
    expect(q('type 00:30+0D01:00')).toBe('-16h')
  })
})

describe('clock types with each other', () => {
  it('gives the finer type and the right value', () => {
    expect(q('09:30+00:00:30')).toBe('09:30:30')
    expect(q('type 09:30+00:00:30')).toBe('-18h')
    expect(q('09:30:00.000+00:01')).toBe('09:31:00.000')
    expect(q('09:30:00.000+00:00:01')).toBe('09:30:01.000')
    expect(q('09:30:30-00:01')).toBe('09:29:30')
    expect(q('type 00:00:01.000-00:01')).toBe('-19h')
  })
  it('keeps the same type for the same type', () => {
    expect(q('type 09:30+00:01')).toBe('-17h')
  })
})

describe('deltas keeps one range type', () => {
  it('turns months into ints', () => {
    expect(q('type deltas 2024.03m 2024.05m')).toBe('6h')
  })
  it('keeps longs and floats', () => {
    expect(q('deltas 1 3 7')).toBe('1 2 4')
    expect(q('deltas 1.5 2.5')).toBe('1.5 1')
  })
  it('keeps clock types and timespans', () => {
    expect(q('deltas 09:30 09:45')).toBe('09:30 00:15')
    expect(q('type deltas 0D01 0D02')).toBe('16h')
  })
  it('is empty for an empty list and unchanged for an atom', () => {
    expect(q('deltas 3')).toBe('3')
    expect(q('count deltas 0#0')).toBe('0')
  })
})

describe('empty arithmetic keeps the matrix type', () => {
  it('works for subtraction, multiplication and either order', () => {
    expect(q('type (0#1h)-1h')).toBe('6h')
    expect(q('type 2h*0#1h')).toBe('6h')
    expect(q('type 1.5*0#1')).toBe('9h')
    expect(q('type (0#1)+1.5')).toBe('9h')
    expect(q('type 0#1')).toBe('7h')
  })
  it('gives empty temporal results', () => {
    expect(q('type 2024.01.01D00:00-0#2024.01.01D00:00')).toBe('16h')
  })
})
