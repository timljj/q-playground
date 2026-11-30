import { describe } from 'vitest'
import { check } from '../roundA/util'

const KT = 'kt:([k:`a`b`c] v:1 2 3; w:10 20 30)\n'
const M = 'm:([a:`x`x`y; b:1 2 1] v:10 20 30)\n'
const withKt = (cases: [string, string][]): [string, string][] => cases.map(([s, o]) => [KT + s, o])
const withM = (cases: [string, string][]): [string, string][] => cases.map(([s, o]) => [M + s, o])

describe('lookup in a keyed table with one key column', () => {
  check(withKt([
    ['kt`b', 'v| 2\nw| 20'],
    ['kt[`b]', 'v| 2\nw| 20'],
    ['kt`z', 'v| 0N\nw| 0N'],
    ['kt[`a`c]', 'v w\n----\n1 10\n3 30'],
    ['kt[`z`a]', 'v  w\n-----\n0N 0N\n1  10'],
    ['kt 1', 'v| 0N\nw| 0N'],
  ]))
})

describe('lookup in a keyed table with several key columns', () => {
  check(withM([
    ['m[(`x;2)]', 'v| 20'],
    ['m(`y;1)', 'v| 30'],
    ['m[`x;2]', 'v| 20'],
    ['m[(`z;9)]', 'v| 0N'],
    ['m[(`x;3)]', 'v| 0N'],
    ['m[`x]', "'length"],
  ]))
})

describe('lookup with a table of keys', () => {
  check(withKt([
    ['kt([] k:`c`a)', 'v w\n----\n3 30\n1 10'],
    ['kt([] k:`z)', 'v  w\n-----\n0N 0N'],
    ['count kt([] k:`c`a`b)', '3'],
  ]))
})

describe('first and last of tables', () => {
  check(withKt([
    ['first ([] a:1 2;b:`x`y)', 'a| 1\nb| x'],
    ['last ([] a:1 2;b:`x`y)', 'a| 2\nb| y'],
    ['first kt', 'v| 1\nw| 10'],
    ['last kt', 'v| 3\nw| 30'],
    ['(first select from kt where v>10)`v', '0N'],
    ['(last ([] a:`long$()))`a', '0N'],
  ]))
})

describe('key, value, cols and count of keyed tables', () => {
  check(withKt([
    ['key kt', 'k\n-\na\nb\nc'],
    ['value kt', 'v w\n----\n1 10\n2 20\n3 30'],
    ['0!kt', 'k v w\n------\na 1 10\nb 2 20\nc 3 30'],
    ['cols kt', '`k`v`w'],
    ['count kt', '3'],
    ['count keys kt', '1'],
    ['2!0!kt', 'k v| w\n---| --\na 1| 10\nb 2| 20\nc 3| 30'],
  ]))
})

describe('xkey', () => {
  check([
    ['`k xkey ([] k:`a`b; v:1 2)', 'k| v\n-| -\na| 1\nb| 2'],
    ['`v xkey ([] k:`a`b; v:1 2)', 'v| k\n-| -\n1| a\n2| b'],
    ['`v`k xkey ([] k:`a`b; v:1 2;w:5 6)', 'v k| w\n---| -\n1 a| 5\n2 b| 6'],
    ['t:([] g:`a`b`a`b; v:1 2 3 4)\n`g xkey t', 'g| v\n-| -\na| 1\nb| 2\na| 3\nb| 4'],
    ['(`k xkey ([k:`a`b] v:1 2))~([k:`a`b] v:1 2)', '1b'],
    ['`zz xkey ([] k:`a`b)', "'type"],
    ['`g xkey 5', "'type"],
  ])
})
