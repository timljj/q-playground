import { describe, it, expect } from 'vitest'
import { format } from '../src/q/format'
import {
  long, float, bool, sym, char, date, time, timestamp, vec, longs, floats, bools, syms, str, list, dict, table, keyed, emptyVector,
} from '../src/q/values'

describe('format atoms', () => {
  it('formats longs, floats, booleans', () => {
    expect(format(long(5))).toBe('5')
    expect(format(long(-3))).toBe('-3')
    expect(format(float(3))).toBe('3f')
    expect(format(float(0.5))).toBe('0.5')
    expect(format(bool(true))).toBe('1b')
    expect(format(bool(false))).toBe('0b')
  })
  it('formats symbols and chars', () => {
    expect(format(sym('a'))).toBe('`a')
    expect(format(sym(''))).toBe('`')
    expect(format(char('a'))).toBe('"a"')
  })
  it('formats nulls', () => {
    expect(format(long(NaN))).toBe('0N')
    expect(format(float(NaN))).toBe('0n')
  })
  it('formats temporal atoms', () => {
    expect(format(date(8781))).toBe('2024.01.16')
    expect(format(time(34200000))).toBe('09:30:00.000')
    expect(format(timestamp((8781n * 86400000n + 34200000n) * 1000000n))).toBe('2024.01.16D09:30:00.000000000')
  })
})

describe('format vectors', () => {
  it('formats long vectors space separated', () => {
    expect(format(longs([1, 3, 6]))).toBe('1 3 6')
  })
  it('prefixes single-item vectors with a comma', () => {
    expect(format(longs([5]))).toBe(',5')
    expect(format(syms(['a']))).toBe(',`a')
    expect(format(bools([1]))).toBe(',1b')
    expect(format(floats([5]))).toBe(',5f')
  })
  it('formats float vectors, with f only when all whole', () => {
    expect(format(floats([0.5, 1, 1.5]))).toBe('0.5 1 1.5')
    expect(format(floats([1, 2, 3]))).toBe('1 2 3f')
  })
  it('formats boolean and symbol vectors', () => {
    expect(format(bools([1, 0, 1]))).toBe('101b')
    expect(format(syms(['a', 'b', 'c']))).toBe('`a`b`c')
  })
  it('formats strings', () => {
    expect(format(str('abc'))).toBe('"abc"')
    expect(format(str(''))).toBe('""')
  })
  it('formats empty typed vectors with a cast', () => {
    expect(format(emptyVector('long'))).toBe('`long$()')
    expect(format(emptyVector('symbol'))).toBe('`symbol$()')
  })
  it('formats date vectors', () => {
    expect(format(vec('date', [8781, 8782]))).toBe('2024.01.16 2024.01.17')
  })
})

describe('format lists, dicts, tables', () => {
  it('shows each item of a general list on its own line', () => {
    expect(format(list([long(1), sym('a'), char('b')]))).toBe('1\n`a\n"b"')
  })
  it('shows an empty general list as ()', () => {
    expect(format(list([]))).toBe('()')
  })
  it('formats dicts as key| value rows', () => {
    expect(format(dict(syms(['a', 'b']), longs([1, 2])))).toBe('a| 1\nb| 2')
  })
  it('pads dict keys to equal width', () => {
    expect(format(dict(syms(['ab', 'c']), longs([1, 2])))).toBe('ab| 1\nc | 2')
  })
  it('formats a table as a console grid', () => {
    const t = table(['sym', 'price'], [syms(['AAPL', 'MSFT']), floats([10.5, 8])])
    expect(format(t)).toBe('sym  price\n----------\nAAPL 10.5\nMSFT 8')
  })
  it('formats a keyed table with a | separator', () => {
    const k = table(['sym'], [syms(['AAPL'])])
    const v = table(['mx'], [floats([10.5])])
    expect(format(keyed(k, v))).toBe('sym | mx\n----| ----\nAAPL| 10.5')
  })
})
