import { describe, expect, it } from 'vitest'
import { tokenize } from '../../src/q/lexer'
import { parseExpression } from '../../src/q/parser'
import { q } from '../helpers'

// The text and type of each token except the final end-of-input marker.
const lex = (src: string): string[] => tokenize(src).slice(0, -1).map((t) => `${t.type}:${t.text}`)

describe('lexing the new adverbs', () => {
  it.each([
    ["+'", ['verb:+', "adverb:'"]],
    ['+/:', ['verb:+', 'adverb:/:']],
    ['+\\:', ['verb:+', 'adverb:\\:']],
    ["-':", ['verb:-', "adverb:':"]],
    ['f/', ['name:f', 'adverb:/']],
  ])('%s', (src, expected) => {
    expect(lex(src as string)).toEqual(expected)
  })

  it('keeps floats and dotted symbols whole', () => {
    expect(lex('1.5 .5')).toEqual(['literal:1.5 .5'])
    expect(lex('`a.b')).toEqual(['literal:`a.b'])
  })
})

describe('parsing the new forms', () => {
  it('parses cond into a lazy cond node', () => {
    expect(parseExpression('$[a;b;c]').kind).toBe('cond')
  })
  it('keeps $ with two arguments as an ordinary call (a cast)', () => {
    expect(parseExpression('$[a;b]').kind).toBe('apply')
    expect(q('$[1;2]')).toBe("'type")
  })
  it('parses compound and index assignment', () => {
    expect(parseExpression('x+:1')).toMatchObject({ kind: 'assign', name: 'x' })
    expect(parseExpression('a[0]:5')).toMatchObject({ kind: 'assignIndex', name: 'a' })
    expect(parseExpression('a::5')).toMatchObject({ kind: 'assign', global: true })
  })
  it('rejects a cond with an empty slot', () => {
    expect(q('$[1;;3]')).toBe("'parse")
  })
  it('treats a verb with nothing on its right as a projection', () => {
    expect(q('f:1+;f 2')).toBe('3')
  })
})
