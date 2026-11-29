// Verification tests for how source text is split into lines, statements and literals.
// Each test states the real q behaviour (with the KX documentation page it comes from)
// so the interpreter can be fixed test-first. Tests marked "guard" already pass and
// protect behaviour that was checked and found correct.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { createSession, runScript } from '../../src/q'

describe('continuation lines (code.kx.com/q/learn/startingkdb/language/)', () => {
  // KX: "Any line that is indented is taken to be a continuation of the previous line.
  // Blank lines, superfluous blanks, and lines that are comments (begin with /) are
  // ignored in determining this."
  it('joins an indented line to the previous code line even across blank and comment lines', () => {
    // This is the exact script from the KX page. The doc shows a is 5 6 7, i.e. 1 2 3 + 4:
    // the indented " 3" joins the vector 1 2, and "    + 4" then adds 4 to all of it.
    const script = ['a:1 2', '', '/ this is a comment line', '', ' 3', '    + 4', '', 'b:"abc"'].join('\n')
    const session = createSession()
    runScript(script, session)
    expect(q('a', session)).toBe('5 6 7')
    expect(q('b', session)).toBe('"abc"')
  })

  it('joins an indented line that follows a single blank line', () => {
    // Today the blank line ends the statement, so " +2" runs alone and gives 'nyi.
    expect(q('x:1\n\n +2\nx')).toBe('3')
  })

  it('treats an indented number on the next line as more items of the same vector', () => {
    // "1 2" followed by an indented "3" is the vector 1 2 3, not "1 2" indexed by 3.
    expect(q('a:1 2\n 3\na')).toBe('1 2 3')
  })
})

describe('a lone \\ line ends the script (code.kx.com/q/basics/syntax/#comments)', () => {
  // KX: "When not terminating a multi-line comment, a singleton \ will exit the script."
  it('ignores everything after a lone \\ line', () => {
    const session = createSession()
    // In a JS string '\\' is ONE backslash character, so this line is just "\".
    const results = runScript('a:42\n\\\nignore this and what follows\nthe restroom at the end of the universe', session)
    expect(results.filter((r) => r.kind === 'error')).toEqual([]) // today: 'parse
    expect(q('a', session)).toBe('42')
  })
})

describe('negative temporal literals', () => {
  it('keeps the minus sign of a negative time literal', () => {
    // Today the lexer reads the digits after "-" as a time but forgets the sign,
    // so -09:30:00.000 silently becomes +09:30:00.000. A negative time is before midnight.
    expect(q('(-09:30:00.000)<00:00:00.000')).toBe('1b')
  })
})

describe('float literal spellings (code.kx.com/q/basics/syntax/ "Nouns")', () => {
  // KX: numerical constants use "both decimal and exponential notation for floating-point numbers".
  it('reads exponent notation as a float', () => {
    expect(q('1e3')).toBe('1000f') // today: 'e3 (it reads 1, then an undefined name e3)
  })

  it('reads a trailing decimal point as a float', () => {
    expect(q('1.')).toBe('1f') // today: 'parse
  })

  it('reads a leading decimal point as a float', () => {
    expect(q('.5')).toBe('0.5') // today: 'nyi
  })
})

describe('guard: scan with a space before its argument', () => {
  // Lead checked: "+\ 1 2 3 4" works. The earlier report came from writing it inside a
  // JavaScript string: there "\ " is an escape that turns into a plain space, so the
  // interpreter received "+ 1 2 3 4". In JS source the q backslash must be written "\\".
  it('scans +\\ 1 2 3 4 to running totals', () => {
    expect(q('+\\ 1 2 3 4')).toBe('1 3 6 10')
  })
})
