// Verification tests for function calls, keywords and error codes.
// Each test asserts real q behaviour (or the project's own documented rule) and fails today.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

describe('calling a lambda with no arguments (code.kx.com/q/basics/syntax/ "Bracket notation")', () => {
  // KX: "f[] evaluates the no-argument function f."
  // Today f[] returns a projection {1+1}[] instead of running the body.
  it('runs an anonymous lambda called with empty brackets', () => {
    expect(q('{1+1}[]')).toBe('2')
  })

  it('runs a named lambda called with empty brackets', () => {
    expect(q('f:{1+1};f[]')).toBe('2')
  })
})

describe("words outside the subset raise 'nyi (README: \"Anything not listed above raises 'nyi\")", () => {
  // Today these real q keywords are treated as undefined variables, so the user sees
  // 'not, 'key ... which reads like "you typed a name that does not exist".
  it.each([
    ['not 1b'],
    ['key `a`b!1 2'],
    ['string 1'],
    ['asc 3 1 2'],
    ['reverse 1 2 3'],
    ['distinct 1 1 2'],
    ['delete from trade'],
  ])("%s gives 'nyi", (input) => {
    expect(q(input)).toBe("'nyi")
  })

  it("still reports a genuinely undefined name by its own name, as q does", () => {
    expect(q('foo')).toBe("'foo") // guard: passes today
  })
})

describe('the $[;;] conditional is outside the subset', () => {
  // Today the arguments of $[...] are all evaluated before the 'nyi check, so a
  // recursive function such as factorial recurses forever and reports 'stack.
  // The user should be told the feature is not implemented.
  it("reports 'nyi rather than 'stack for a recursive conditional", () => {
    expect(q('f:{[n] $[n<1;1;n*f n-1]};f 5')).toBe("'nyi")
  })
})

describe('where on a long vector (code.kx.com/q/ref/where/)', () => {
  // KX: "returns a vector containing, for each item of x, that number of copies of its index"
  // and "x can be a boolean, int, or long vector". Today a long vector gives 'type.
  it('repeats each index by its count', () => {
    expect(q('where 2 3 0 1')).toBe('0 0 1 1 1 3')
  })

  it('treats 0/1 longs like booleans', () => {
    expect(q('where 0 1 1 0 1')).toBe('1 2 4')
  })
})
