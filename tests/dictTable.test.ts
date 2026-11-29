import { describe, it, expect } from 'vitest'
import { q } from './helpers'

const check = (cases: [string, string][]): void => {
  it.each(cases)('%s', (input, expected) => {
    expect(q(input)).toBe(expected)
  })
}

describe('dicts', () => {
  check([
    ['`a`b!1 2', 'a| 1\nb| 2'],
    ['d:`a`b!1 2;d`a', '1'],
    ['d:`a`b!1 2;d`b`a', '2 1'],
    ['d:`a`b!1 2;d`z', '0N'],
    ['d:`a`b!1 2;d*10', 'a| 10\nb| 20'],
    ['`a`b!1 2 3', "'length"],
    ['(`a`b!1 2),`c`d!3 4', 'a| 1\nb| 2\nc| 3\nd| 4'],
    ['(`a`b!1 2),`b`c!8 9', 'a| 1\nb| 8\nc| 9'],
    ['count `a`b!1 2', '2'],
    ['sum `a`b!1 2', '3'],
    ['`a!1', 'a| 1'],
    ['1 2!3 4', '1| 3\n2| 4'],
  ])
})

describe('unkeyed tables', () => {
  check([
    ['([] a:1 2; b:`x`y)', 'a b\n---\n1 x\n2 y'],
    ['([] a:1 2; b:`x)', 'a b\n---\n1 x\n2 x'],
    ['([] a:1 2; b:1 2 3)', "'length"],
    ['t:([] a:1 2 3; b:`x`y`z);t`a', '1 2 3'],
    ['t:([] a:1 2 3; b:`x`y`z);t`nope', "'type"],
    ['t:([] a:1 2 3; b:`x`y`z);t 0', 'a| 1\nb| x'],
    ['t:([] a:1 2 3; b:`x`y`z);t 0 2', 'a b\n---\n1 x\n3 z'],
    ['t:([] a:1 2 3; b:`x`y`z);count t', '3'],
    ['flip `a`b!(1 2;3 4)', 'a b\n---\n1 3\n2 4'],
    ['flip ([] a:1 2; b:3 4)', 'a| 1 2\nb| 3 4'],
    ['flip (1 2;3 4)', '1 3\n2 4'],
    ['([] a:1 2),([] a:3)', 'a\n-\n1\n2\n3'],
    ['([] a:1),([] b:2)', "'type"],
    ['([] a:1.5 2; b:"ab")', 'a   b\n-----\n1.5 a\n2   b'],
    ['count trade', '20'],
    ['first trade`sym', '`AAPL'],
  ])
})

describe('keyed tables', () => {
  check([
    ['([k:`a`b] v:1 2)', 'k| v\n-| -\na| 1\nb| 2'],
    ['1!([] k:`a`b; v:1 2)', 'k| v\n-| -\na| 1\nb| 2'],
    ['0!([k:`a`b] v:1 2)', 'k v\n---\na 1\nb 2'],
    ['1!([] a:1 2)', "'domain"],
    ['count ([k:`a`b] v:1 2)', '2'],
  ])
})
