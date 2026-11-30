// Fix round 4: smart punctuation is repaired only outside string literals; `week$ date.
import { describe, expect, it } from 'vitest'
import { normalizeSource } from '../../src/q/lexer'
import { q } from '../helpers'

describe('normalizeSource leaves string literals alone', () => {
  it('keeps curly single quotes inside a string', () => {
    expect(normalizeSource('"‘a’"')).toBe('"‘a’"')
  })
  it('keeps dashes inside a string', () => {
    expect(normalizeSource('"a—b"')).toBe('"a—b"')
  })
  it('still repairs curly quotes outside strings', () => {
    expect(normalizeSource('‘1’ "x" ‘abc')).toBe("'1' \"x\" `abc")
  })
  it('turns curly double quotes that delimit a string into straight ones', () => {
    expect(normalizeSource('“ab”')).toBe('"ab"')
    expect(normalizeSource('“‘a’”')).toBe('"‘a’"')
  })
  it('handles an escaped quote inside a string', () => {
    expect(normalizeSource('"a\\"‘b" ‘1')).toBe('"a\\"‘b" \'1')
  })
  it('lets a curly string evaluate with its content intact', () => {
    expect(q('“‘a’”')).toBe('"‘a’"')
  })
})

describe('`week$ date', () => {
  it('gives the Monday on or before a date', () => {
    expect(q('`week$2024.05.08')).toBe('2024.05.06') // a Wednesday
  })
  it('leaves a Monday unchanged', () => {
    expect(q('`week$2024.05.06')).toBe('2024.05.06')
  })
  it('works for a Sunday and for dates before 2000', () => {
    expect(q('`week$2024.05.12')).toBe('2024.05.06')
    expect(q('`week$1999.12.31')).toBe('1999.12.27')
  })
  it('works on a timestamp and on a list', () => {
    expect(q('`week$2024.05.08D12:00:00')).toBe('2024.05.06')
    expect(q('`week$2024.05.08 2024.05.06')).toBe('2024.05.06 2024.05.06')
  })
  it('is a type error for a month', () => {
    expect(q('`week$2024.05m')).toBe("'type")
  })
})
