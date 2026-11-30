// Fix round 3: infinities and nulls survive casts and integer arithmetic.
// https://code.kx.com/q/ref/cast/ and https://code.kx.com/q/basics/datatypes/
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('casting an infinity gives the target infinity', () => {
  it('month infinity to timestamp', () => {
    expect(q('`timestamp$0Wm')).toBe('0Wp')
  })
  it('date infinity to timestamp and back', () => {
    expect(q('`timestamp$0Wd')).toBe('0Wp')
    expect(q('`date$0Wp')).toBe('0Wd')
  })
  it('negative infinity stays negative', () => {
    expect(q('`timestamp$-0Wd')).toBe('-0Wp')
  })
  it('a long infinity casts to a date infinity', () => {
    expect(q('`date$0W')).toBe('0Wd')
  })
  it('nulls cast to the target null', () => {
    expect(q('`timestamp$0Nm')).toBe('0Np')
    expect(q('`month$0Nd')).toBe('0Nm')
  })
  it('never reports limit for an ordinary cast of an infinity', () => {
    expect(q('`minute$0Wp')).toBe('0Wu')
  })
})

describe('adding or subtracting a whole number keeps an infinity', () => {
  it('month, date, time and timestamp', () => {
    expect(q('0Wm+1')).toBe('0Wm')
    expect(q('1+0Wd')).toBe('0Wd')
    expect(q('-0Wd-5')).toBe('-0Wd')
    expect(q('0Wt+1')).toBe('0Wt')
    expect(q('0Wp+1')).toBe('0Wp')
  })
  it('ordinary values still move', () => {
    expect(q('2024.01m+1')).toBe('2024.02m')
  })
})

describe('timestamp and timespan arithmetic with an infinity', () => {
  it('stays infinite instead of overflowing', () => {
    expect(q('0Wp+0D01')).toBe('0Wp')
    expect(q('0D01+0Wp')).toBe('0Wp')
    expect(q('0Wd+0D01')).toBe('0Wp')
  })
  it('keeps finite arithmetic exact', () => {
    expect(q('2024.01.01D00:00+1D')).toBe('2024.01.02D00:00:00.000000000')
  })
})
