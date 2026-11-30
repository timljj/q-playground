// Fix round 3: the iPad's smart left single quote.
import { describe, expect, it } from 'vitest'
import { normalizeSource } from '../../src/q/lexer'
import { q } from '../helpers'

describe('smart single quotes from the iPad keyboard', () => {
  it('turns a left quote before a letter into a backtick (a symbol)', () => {
    expect(normalizeSource('t:‘sym')).toBe('t:`sym')
    expect(q('type ‘sym')).toBe('-11h')
    expect(q('‘a‘b')).toBe('`a`b')
  })
  it('turns a left quote before anything else into the each adverb quote', () => {
    expect(normalizeSource('‘')).toBe("'")
    expect(normalizeSource('+‘ 1 2')).toBe("+' 1 2")
    expect(normalizeSource('f‘[1;2]')).toBe("f'[1;2]")
    expect(normalizeSource('x ‘')).toBe("x '")
  })
  it('turns a right quote into a plain quote everywhere', () => {
    expect(normalizeSource('{x+1}’ 1 2')).toBe("{x+1}' 1 2")
    expect(normalizeSource('’a')).toBe("'a")
  })
  it('still converts curly double quotes and dashes', () => {
    expect(normalizeSource('“a”—1')).toBe('"a"-1')
  })
})
