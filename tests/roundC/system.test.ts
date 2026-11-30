import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { createSession, runScript } from '../../src/q'

const WHOLE_NUMBER = /^\d+$/

describe('\\t timing', () => {
  it('returns elapsed milliseconds as a long', () => {
    const last = runScript('\\t 1+1', createSession()).at(-1)
    expect(last?.kind).toBe('value')
    expect(last?.value).toMatchObject({ tag: 'atom', type: 'long' })
    expect(q('\\t 1+1')).toMatch(WHOLE_NUMBER)
  })
  it('repeats with \\t:n', () => {
    expect(q('\\t:5 1+1')).toMatch(WHOLE_NUMBER)
    expect(q('\\t:0 1+1')).toMatch(WHOLE_NUMBER)
    expect(q('n:0\n\\t:3 n+:1\nn')).toBe('3')
    expect(q('n:0\n\\t:0 n+:1\nn')).toBe('0')
  })
  it('shows the timer interval (always off) with no expression', () => {
    expect(q('\\t')).toBe('0')
  })
  it('runs the expression in the session', () => {
    expect(q('\\t x:5\nx')).toBe('5')
  })
  it('passes errors on', () => {
    expect(q('\\t 1+`a')).toBe("'type")
    expect(q('\\t (1+')).toBe("'parse")
    expect(q('\\t:x 1')).toBe("'parse")
  })
})

describe('\\ts time and space', () => {
  it('gives milliseconds and a space figure of 0', () => {
    expect(q('\\ts 1+1')).toMatch(/^\d+ 0$/)
    expect(q('\\ts:3 1+1')).toMatch(/^\d+ 0$/)
  })
  it('needs an expression', () => {
    expect(q('\\ts')).toBe("'parse")
  })
})

describe('\\v and \\a', () => {
  it('lists variables sorted, including the sample tables', () => {
    expect(q('\\v')).toBe('`quote`trade')
    expect(q('b:1\na:2\n\\v')).toBe('`a`b`quote`trade')
  })
  it('lists only tables for \\a', () => {
    expect(q('x:5\n\\a')).toBe('`quote`trade')
    expect(q('tt:([] a:1 2)\n\\a')).toBe('`quote`trade`tt')
  })
  it('gives an empty symbol list when there is nothing', () => {
    const session = createSession()
    session.globals.clear()
    expect(q('\\v', session)).toBe('`symbol$()')
    expect(q('\\a', session)).toBe('`symbol$()')
  })
})

describe('other system commands', () => {
  it('explains that \\l cannot load files in a browser', () => {
    const error = q('\\l sp.q')
    expect(error).toMatch(/^'nyi/)
    expect(error).toMatch(/browser/)
  })
  it('reports unknown commands as nyi', () => {
    expect(q('\\z')).toBe("'nyi")
    expect(q('\\\\')).toBe("'nyi")
  })
})

describe('how system lines are told apart', () => {
  it('still ends the script at a lone backslash', () => {
    expect(runScript('1\n\\\n2', createSession())).toHaveLength(1)
  })
  it('ignores backslash lines inside a block comment', () => {
    const results = runScript('1\n/\n\\t 99\n\\\n5', createSession())
    expect(results.map((r) => r.source)).toEqual(['1', '5'])
  })
  it('does not confuse scan after a verb with a system command', () => {
    expect(q('+\\1 2 3')).toBe('1 3 6')
  })
  it('keeps the source text and line number', () => {
    const [first] = runScript('1\n\\t 1+1', createSession())
    expect(first).toMatchObject({ source: '1', line: 1 })
    const second = runScript('1\n\\t 1+1', createSession())[1]
    expect(second).toMatchObject({ source: '\\t 1+1', line: 2 })
  })
})
