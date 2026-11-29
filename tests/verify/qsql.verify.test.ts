// Verification tests for q-SQL results. Each asserts real q behaviour from KX docs.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { createSession, runScript } from '../../src/q'

// The table used on code.kx.com/q/ref/select/: the m rows come before the f row.
const PEOPLE = 't:([] name:`tom`dick`harry`jack`jill; sex:`m`m`m`m`f; eye:`blue`green`blue`blue`gray)'

describe('select ... by sorts the result by its key (code.kx.com/q/ref/select/)', () => {
  // KX: "Where there is a By phrase, and no sort order is specified, the result is
  // sorted ascending by its key." Today groups come out in first-appearance order.
  // `exec col from keyedTable` reads one column back as a plain vector, so the tests
  // check only the row order and not the text layout.
  it('sorts by a single by column (the KX example puts f before m)', () => {
    expect(q(`${PEOPLE};exec sex from select name,eye by sex from t`)).toBe('`f`m')
  })

  it('sorts by several by columns, left column first (KX: f gray, m blue, m green)', () => {
    expect(q(`${PEOPLE};exec eye from select name by sex,eye from t`)).toBe('`gray`blue`green')
  })

  it('sorts the trade preset query alphabetically by sym', () => {
    // This is the "q-SQL on trade" preset line; real q lists AAPL, GOOG, MSFT.
    expect(q('exec sym from select avg price by sym from trade')).toBe('`AAPL`GOOG`MSFT')
  })

  it('sorts numeric keys ascending', () => {
    // Today: 100 200 300 0 400 500 (order of first appearance).
    expect(q('exec size from select n:count price by 100 xbar size from trade')).toBe('0 100 200 300 400 500')
  })
})

describe('result column names (code.kx.com/q4m3/9_Queries_q-sql/ section 9.3.2.1)', () => {
  // KX: "Normally the name is taken from the left-most term in the column expression."
  // "When q cannot determine a name it uses x."
  // "If q's chosen name duplicates a previously determined column name, it will suffix
  // it with 1, 2, etc. to make it unique."
  // The KX example `select c1, c1, 2*c2, c2+c3 from t` prints the columns c1 c11 x c2.
  const T = 't:([] c1:`a`b`c; c2:10 20 30; c3:1.1 2.2 3.3)'

  // Run the KX query, store it in r, then read one column of r by name.
  const column = (name: string): string => {
    const session = createSession()
    runScript(`${T};r:select c1, c1, 2*c2, c2+c3 from t`, session)
    return q(`r\`${name}`, session)
  }

  it('renames a duplicate column with a 1 suffix', () => {
    expect(column('c11')).toBe('`a`b`c') // today: 'type (no column c11; both are named c1)
  })

  it('names 2*c2 x because its left-most term (2) is not a column', () => {
    expect(column('x')).toBe('20 40 60') // today the column is called c2
  })

  it('keeps c2 as the name of c2+c3', () => {
    expect(column('c2')).toBe('11.1 22.2 33.3')
  })
})

describe('keyed table with no value columns', () => {
  it('does not print the JavaScript word "undefined"', () => {
    // `select by s` on a table whose only column is s leaves no value columns.
    expect(q('select by s from ([] s:`x`y`x)')).not.toContain('undefined')
  })
})
