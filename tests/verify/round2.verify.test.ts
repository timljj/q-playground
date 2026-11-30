// Second-round verification tests: problems found while re-checking the fixes.
// Each test states the expected q behaviour and fails today.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('select ... by a string column', () => {
  // A string column is a general list whose items are char vectors ("ab" is 2 chars).
  // Today the grouping code reads `.value` from each item, which only atoms have, so every
  // string gets the same (undefined) key and all rows fall into ONE group: a silent wrong answer.
  const T = 't:([] s:("ab";"cd";"ab"); v:1 2 3)'

  it('makes one group per distinct string', () => {
    // exec reads the n column back as a plain vector: "ab" has 2 rows, "cd" has 1.
    expect(q(`${T};exec n from select n:count v by s from t`)).toBe('2 1') // today: ,3
  })

  it('sums each string group separately', () => {
    expect(q(`${T};exec v from select sum v by s from t`)).toBe('4 2') // today: ,6
  })
})

describe('vector notation with a leading-dot float (code.kx.com/q/basics/syntax/ "Vector notation")', () => {
  // .5 is now a float literal on its own, but a space-separated list does not absorb it yet:
  // "2 .5" is read as the atom 2 indexed by 0.5, which gives 'type.
  it('reads 2 .5 as one float vector', () => {
    expect(q('2 .5')).toBe('2 0.5')
  })

  it('reads 1 -.5 as one float vector', () => {
    expect(q('1 -.5')).toBe('1 -0.5')
  })
})

describe("an unsupported verb used infix reports 'nyi before its arguments run", () => {
  // The $[...] fix checks the verb first only for bracket calls. For infix use such as x&y
  // both sides are still evaluated first, so a recursive call never stops and gives 'stack.
  it("reports 'stack for a runaway recursion through & (now implemented)", () => {
    expect(q('f:{x&f x};f 1')).toBe("'stack")
  })
})
