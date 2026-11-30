import { describe, it, expect } from 'vitest'
import { normalizeSource, tokenize, type Token } from '../src/q/lexer'
import { long, float, bool, sym, char, longs, floats, bools, syms, str, vec, date, time, timestamp } from '../src/q/values'

// Tokens without the trailing end-of-input marker.
const lex = (src: string): Token[] => tokenize(src).filter((t) => t.type !== 'eof')
// Compact "type:text" view for easy comparison.
const shape = (src: string): string[] => lex(src).map((t) => `${t.type}:${t.text}`)

describe('lexer: literals', () => {
  it('lexes numbers', () => {
    expect(lex('42')[0].value).toEqual(long(42))
    expect(lex('2.5')[0].value).toEqual(float(2.5))
    expect(lex('3f')[0].value).toEqual(float(3))
  })
  it('joins space-separated numbers into one vector token', () => {
    expect(lex('1 2 3')).toHaveLength(1)
    expect(lex('1 2 3')[0].value).toEqual(longs([1, 2, 3]))
  })
  it('promotes a vector to float when any item is float', () => {
    expect(lex('1 2.5')[0].value).toEqual(floats([1, 2.5]))
    expect(lex('1 2 3f')[0].value).toEqual(floats([1, 2, 3]))
  })
  it('lexes symbols and symbol vectors', () => {
    expect(lex('`a')[0].value).toEqual(sym('a'))
    expect(lex('`a`b`c')).toHaveLength(1)
    expect(lex('`a`b`c')[0].value).toEqual(syms(['a', 'b', 'c']))
    expect(lex('`')[0].value).toEqual(sym(''))
  })
  it('lexes boolean atoms and vectors', () => {
    expect(lex('101b')[0].value).toEqual(bools([1, 0, 1]))
    expect(lex('1b')[0].value).toEqual(bool(true))
  })
  it('lexes strings: multi-char is a vector, one char is an atom', () => {
    expect(lex('"abc"')[0].value).toEqual(str('abc'))
    expect(lex('"a"')[0].value).toEqual(char('a'))
    expect(lex('""')[0].value).toEqual(str(''))
  })
  it('handles string escapes', () => {
    expect(lex('"a\\"b"')[0].value).toEqual(str('a"b'))
    expect(lex('"a\\\\b"')[0].value).toEqual(str('a\\b'))
    expect(lex('"a\\nb"')[0].value).toEqual(str('a\nb'))
    expect(lex('"a\\tb"')[0].value).toEqual(str('a\tb'))
  })
  it('normalizes curly quotes to straight quotes', () => {
    expect(lex('“abc”')[0].value).toEqual(str('abc'))
  })
  it('lexes dates, times and timestamps', () => {
    expect(lex('2024.01.15')[0].value).toEqual(date(8780))
    expect(lex('09:30:00.000')[0].value).toEqual(time(34200000))
    expect(lex('2024.01.15D09:30:00.000000000')[0].value).toEqual(timestamp((8780n * 86400000n + 34200000n) * 1000000n))
  })
  it('lexes null literals', () => {
    expect(lex('0N')[0].value).toEqual(long(NaN))
    expect(lex('0n')[0].value).toEqual(float(NaN))
  })
  it('joins date literals into a date vector', () => {
    expect(lex('2024.01.15 2024.01.16')[0].value).toEqual(vec('date', [8780, 8781]))
  })
})

describe('lexer: verbs, names, punctuation', () => {
  it('lexes operators, including two-character ones', () => {
    expect(shape('<= >= <>')).toEqual(['verb:<=', 'verb:>=', 'verb:<>'])
    expect(shape('+ - * % = < > ~ ! , #').every((s) => s.startsWith('verb:'))).toBe(true)
  })
  it('lexes names and keywords', () => {
    expect(shape('til x1')).toEqual(['name:til', 'name:x1'])
  })
  it('lexes brackets, colon and semicolon', () => {
    expect(shape('a:f[1;2]')).toEqual([
      'name:a', 'colon::', 'name:f', 'open:[', 'literal:1', 'semi:;', 'literal:2', 'close:]',
    ])
  })
  it('ends every token list with an eof token', () => {
    expect(tokenize('1').at(-1)?.type).toBe('eof')
    expect(tokenize('').map((t) => t.type)).toEqual(['eof'])
  })
  it('flags an unknown character as an error token', () => {
    expect(lex('1 § 2').some((t) => t.type === 'error')).toBe(true)
  })
  it('flags an unterminated string as an error token', () => {
    expect(lex('"abc').some((t) => t.type === 'error')).toBe(true)
  })
})

describe('lexer: comments vs adverbs', () => {
  it('treats / after whitespace as a comment', () => {
    expect(shape('1+2 / a comment')).toEqual(['literal:1', 'verb:+', 'literal:2'])
  })
  it('treats / at line start as a comment', () => {
    expect(shape('/ whole line comment')).toEqual([])
    expect(shape('a:1\n/ note\nb:2').filter((s) => s.startsWith('name'))).toEqual(['name:a', 'name:b'])
  })
  it('treats / directly after a verb as the over adverb', () => {
    expect(shape('+/1 2 3')).toEqual(['verb:+', 'adverb:/', 'literal:1 2 3'])
    expect(shape('10+/1 2 3')).toEqual(['literal:10', 'verb:+', 'adverb:/', 'literal:1 2 3'])
  })
  it('treats \\ as the scan adverb', () => {
    expect(shape('+\\1 2 3')).toEqual(['verb:+', 'adverb:\\', 'literal:1 2 3'])
  })
  it('skips a block comment between a lone / line and a lone \\ line', () => {
    const src = '1\n/\nthis is ignored\n2+2\n\\\n3'
    const values = lex(src).filter((t) => t.type === 'literal').map((t) => t.text)
    expect(values).toEqual(['1', '3'])
  })
})

describe('lexer: negative literals vs subtraction', () => {
  it('lexes a leading - before a digit as a negative literal', () => {
    expect(lex('-5')[0].value).toEqual(long(-5))
    expect(lex('-2.5')[0].value).toEqual(float(-2.5))
  })
  it('lexes - after ( [ ; or a verb as part of the number', () => {
    expect(lex('(-1)')[1].value).toEqual(long(-1))
    expect(lex('f[-1]')[2].value).toEqual(long(-1))
    expect(lex('1;-1')[2].value).toEqual(long(-1))
    expect(shape('2--1')).toEqual(['literal:2', 'verb:-', 'literal:-1'])
  })
  it('lexes - after whitespace before a digit as negative', () => {
    expect(shape('x -1')).toEqual(['name:x', 'literal:-1'])
  })
  it('lexes x-1 and x - 1 as subtraction', () => {
    expect(shape('x-1')).toEqual(['name:x', 'verb:-', 'literal:1'])
    expect(shape('x - 1')).toEqual(['name:x', 'verb:-', 'literal:1'])
    expect(shape('3-1')).toEqual(['literal:3', 'verb:-', 'literal:1'])
    expect(shape('(a)-1')).toEqual(['open:(', 'name:a', 'close:)', 'verb:-', 'literal:1'])
  })
  it('keeps negative numbers inside a number vector', () => {
    expect(lex('1 -2 3')[0].value).toEqual(longs([1, -2, 3]))
  })
})

describe('lexer: statements and lines', () => {
  it('emits a newline token between lines', () => {
    expect(shape('a:1\nb:2')).toContain('newline:\n')
  })
  it('does not break a statement when the next line starts with whitespace', () => {
    expect(shape('a:1\n +2').some((s) => s.startsWith('newline'))).toBe(false)
  })
  it('ignores newlines inside brackets', () => {
    expect(shape('(1;\n 2)').some((s) => s.startsWith('newline'))).toBe(false)
  })
  it('records 1-based line numbers', () => {
    const toks = lex('a:1\nb:2')
    expect(toks.find((t) => t.text === 'a')?.line).toBe(1)
    expect(toks.find((t) => t.text === 'b')?.line).toBe(2)
  })
  it('keeps start and end offsets for slicing source text', () => {
    const t = lex('  {x+1}')[0]
    expect('  {x+1}'.slice(t.start, t.end)).toBe('{')
  })
})

describe('lexer: iPad smart punctuation', () => {
  it('turns em and en dashes back into minus signs', () => {
    expect(shape('3—1')).toEqual(shape('3-1'))
    expect(shape('3–1')).toEqual(shape('3-1'))
  })
  it('turns curly single quotes back into straight ones', () => {
    expect(normalizeSource('‘1’')).toBe("'1'")
  })
})
