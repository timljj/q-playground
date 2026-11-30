// Re-verification after fix round 3. Each test asserts behaviour documented on code.kx.com and fails today.
// None of these is a regression from fix round 3; they are older gaps found while probing its changes.
// The comment above each group cites the page; "today:" shows what the playground prints now.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

// ---------- in with a general list on the right ----------

// https://code.kx.com/q/ref/in/ : "Where y is ... a list, returns as a boolean atom whether x is an item of y"
// and "Where y is a list there is no iteration through x". Examples from the page:
//   q)"wx" in ("acdexyz";"abcd";"wx")   -> 1b
//   q)1 2 in (1 2;9)                    -> 1b
//   q)1 2 in ((1 2;3 4);9)              -> 0b
//   q)(1 2;3 4) in ((1 2;3 4);9)        -> 1b
describe('x in y where y is a general list tests x as one item', () => {
  it('finds a string among strings', () => {
    expect(q('"wx" in ("acdexyz";"abcd";"wx")')).toBe('1b') // today: 00b
  })
  it('finds a vector that is an item of y', () => {
    expect(q('1 2 in (1 2;9)')).toBe('1b') // today: 00b
  })
  it('does not find a vector that is only nested deeper in y', () => {
    expect(q('1 2 in ((1 2;3 4);9)')).toBe('0b') // today: 00b
  })
  it('finds a list that is an item of y', () => {
    expect(q('(1 2;3 4) in ((1 2;3 4);9)')).toBe('1b') // today: 00b / 00b
  })
})

// ---------- enlist ----------

// https://code.kx.com/q/ref/enlist/ : "Where x is a dictionary, the result is a 1-item table"
//   q)enlist `a`b`c!(1;2 3; 4)  -> a b   c / ------- / 1 2 3 4
// and enlist takes any number of arguments: q)count b:enlist[0;`1;"two";3;`four;5;`6;"seven";8;`nine] -> 10
describe('enlist', () => {
  it('turns a dictionary into a one-row table', () => {
    expect(q('type enlist `a`b!1 2')).toBe('98h') // today: 0h (a one-item general list)
  })
  it('makes a list of several arguments', () => {
    expect(q('count enlist[0;`1;"two";3;`four;5;`6;"seven";8;`nine]')).toBe('10') // today: 'rank
  })
})

// ---------- empty results keep the documented range type ----------

// https://code.kx.com/q/ref/deltas/ : domain/range table H -> i. The result type does not depend on the length,
// and fix round 3 already gives `deltas 1 2h` type 6h; only the empty case keeps the short type.
describe('deltas of an empty short vector', () => {
  it('is an empty int vector', () => {
    expect(q('type deltas 0#1h')).toBe('6h') // today: 5h
  })
})

// ---------- display of nested lists (matrices) ----------

// https://code.kx.com/q/ref/take/ shows how q prints the reshaped results:
//   q)2 4#`Arthur`Steve`Dennis
//   Arthur Steve  Dennis Arthur
//   Steve  Dennis Arthur Steve
//   q)2 3 4#"a"
//   "aaaa" "aaaa" "aaaa"
//   "aaaa" "aaaa" "aaaa"
// The values are right today (count each and first match the page); only the printing differs.
describe('nested lists print one row per item, as q does', () => {
  it('prints a symbol matrix as aligned names without backticks', () => {
    expect(q('2 4#`Arthur`Steve`Dennis')).toBe('Arthur Steve  Dennis Arthur\nSteve  Dennis Arthur Steve')
    // today: `Arthur`Steve`Dennis`Arthur / `Steve`Dennis`Arthur`Steve
  })
  it('prints a list of lists of strings with one row per outer item', () => {
    expect(q('2 3 4#"a"')).toBe('"aaaa" "aaaa" "aaaa"\n"aaaa" "aaaa" "aaaa"') // today: six lines of "aaaa"
  })
})
