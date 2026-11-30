import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { check, same } from './util'

describe('math keywords', () => {
  check([
    ['not 0 1 2', '100b'],
    ['not 1b', '0b'],
    ['not `a', "'type"],
    ['abs -3 2', '3 2'],
    ['abs -2.5', '2.5'],
    ['abs `a', "'type"],
    ['sqrt 4', '2f'],
    ['sqrt 2', '1.414214'],
    ['sqrt 1 4 9', '1 2 3f'],
    ['exp 0', '1f'],
    ['exp 1', '2.718282'],
    ['log 1', '0f'],
    ['log 10', '2.302585'],
    ['floor 2.7', '2'],
    ['floor -2.5', '-3'],
    ['floor 1 2', '1 2'],
    ['ceiling 2.1', '3'],
    ['ceiling -2.5', '-2'],
    ['floor 0n', '0N'],
    ['signum -5 0 3', '-1 0 1i'],
    ['signum -2.5', '-1i'],
    ['reciprocal 4', '0.25'],
    ['reciprocal 2 4', '0.5 0.25'],
    ['7 mod 3', '1'],
    ['-7 mod 3', '2'],
    ['7 1 2 mod 3', '1 1 2'],
    ['5.5 mod 2', '1.5'],
    ['"a" mod 2', "'type"],
    ['1 2 mod 1 2 3', "'length"],
    ['7 div 2', '3'],
    ['-7 div 2', '-4'],
    ['7 8 div 2', '3 4'],
    ['2 xexp 3', '8f'],
    ['2 xlog 8', '3f'],
  ])
})

describe('meta keywords', () => {
  check([
    ['key `a`b!1 2', '`a`b'],
    ['key 3', '0 1 2'],
    ['value `a`b!1 2', '1 2'],
    ['cols ([] a:1 2; b:3 4)', '`a`b'],
    ['cols ([k:1 2] v:3 4)', '`k`v'],
    ['keys ([k:1 2] v:3 4)', ',`k'],
    ['keys ([] a:1 2)', '`symbol$()'],
    ['type 1', '-7h'],
    ['type 1 2', '7h'],
    ['type 1.5', '-9h'],
    ['type "a"', '-10h'],
    ['type "ab"', '10h'],
    ['type `a', '-11h'],
    ['type (1;`a)', '0h'],
    ['type 1b', '-1h'],
    ['type `a`b!1 2', '99h'],
    ['type trade', '98h'],
    ['type {x}', '100h'],
    ['type 2024.01.15', '-14h'],
    ['type (::)', '101h'],
    ['null 1 0N', '01b'],
    ['null 0n', '1b'],
    ['null `a``b', '010b'],
    ['string 42', '"42"'],
    ['string `ab', '"ab"'],
    ['string 2.5', '"2.5"'],
    ['string 2024.01.15', '"2024.01.15"'],
    ['string "abc"', ',"a"\n,"b"\n,"c"'], // string is atomic: one string per char (not a no-op)
  ])
  same([
    ['string 1 2', '(enlist "1";enlist "2")'],
    ['key ([k:1 2] v:3 4)', '([] k:1 2)'],
  ])
})

describe('sorting and sets', () => {
  check([
    ['asc 3 1 2', '1 2 3'],
    ['desc 3 1 2', '3 2 1'],
    ['iasc 3 1 2', '1 2 0'],
    ['idesc 3 1 2', '0 2 1'],
    ['iasc 1 1 0', '2 0 1'],
    ['idesc 1 1 2', '2 0 1'],
    ['asc `b`a', '`a`b'],
    ['asc "cab"', '"abc"'],
    ['asc 0N 1 -1', '0N -1 1'],
    ['asc ()', '()'],
    ['asc (`a;1)', '1\n`a'], // a mixed list sorts by datatype
    ['reverse 1 2 3', '3 2 1'],
    ['reverse "abc"', '"cba"'],
    ['reverse 5', '5'],
    ['reverse ()', '()'],
    ['distinct 1 2 1 3 2', '1 2 3'],
    ['distinct `a`b`a', '`a`b'],
    ['distinct "mississippi"', '"misp"'],
    ['distinct 0#0', '`long$()'],
    ['1 2 3 4 except 2 3', '1 4'],
    ['1 2 3 except 2', '1 3'],
    ['`a`b except `a', ',`b'],
    ['1 2 2 3 inter 2 3', '2 2 3'],
    ['1 2 union 2 3', '1 2 3'],
    ['3 within 1 5', '1b'],
    ['5 within 1 5', '1b'],
    ['0 3 6 within 1 5', '010b'],
    ['`b within `a`c', '1b'],
    ['3 within 5 1', '0b'],
    ['1 within 1 2 3', "'length"],
  ])
  same([
    ['reverse (1 2;3)', '(3;1 2)'],
    ['distinct (1 2;1 2;3)', '(1 2;3)'],
    ['group 1 2 1', '1 2!(0 2;enlist 1)'],
    ['group "aba"', '"ab"!(0 2;enlist 1)'],
    ['1 2 cross 3 4', '(1 3;1 4;2 3;2 4)'],
    ['3 within (1;5)', '1b'],
  ])
})

describe('running and statistical keywords', () => {
  check([
    ['sums 1 2 3', '1 3 6'],
    ['sums 1.5 2.5', '1.5 4'],
    ['sums 0#0', '`long$()'],
    ['prds 1 2 3 4', '1 2 6 24'],
    ['maxs 1 3 2 5', '1 3 3 5'],
    ['mins 3 1 2', '3 1 1'],
    ['prd 1 2 3 4', '24'],
    ['prd 0#0', '1'],
    ['deltas 1 4 9', '1 3 5'],
    ['ratios 1 2 4', '1 2 2f'],
    ['differ 1 1 2', '101b'],
    ['fills 1 0N 3 0N', '1 1 3 3'],
    ['fills 0N 1', '0N 1'],
    ['avgs 1 2 3', '1 1.5 2'],
    ['all 111b', '1b'],
    ['all 110b', '0b'],
    ['any 001b', '1b'],
    ['any 000b', '0b'],
    ['any 0 0 1', '1b'],
    ['all 0#0b', '1b'],
    ['med 1 3 2', '2f'],
    ['med 1 2 3 4', '2.5'],
    ['med 0#0', '0n'],
    ['dev 1 2 3 4', '1.118034'],
    ['var 1 2 3 4', '1.25'],
    ['var enlist 5', '0f'],
    ['sums `a`b', "'type"],
  ])
})

describe('string keywords', () => {
  check([
    ['lower "ABc"', '"abc"'],
    ['upper "abC"', '"ABC"'],
    ['upper `ab', '`AB'],
    ['trim "  a b  "', '"a b"'],
    ['ltrim "  a "', '"a "'],
    ['rtrim " a  "', '" a"'],
    ['lower 5', "'type"],
    ['"abc" like "a*"', '1b'],
    ['"abc" like "a?c"', '1b'],
    ['"abc" like "a?"', '0b'],
    ['"abc" like "[a-b]bc"', '1b'],
    ['"abc" like "[^a]bc"', '0b'],
    ['"" like "*"', '1b'],
    ['"a*c" like "a[*]c"', '1b'],
    ['("ab";"ba") like "a*"', '10b'],
    ['`abc like "ab*"', '1b'],
    ['`a`ba like "a*"', '10b'],
    ['"abc" like 5', "'type"],
    ['"abcabc" ss "bc"', '1 4'],
    ['"abc" ss "z"', '`long$()'],
    ['"," sv ("ab";"cd")', '"ab,cd"'],
    ['10 sv 1 2 3', '123'],
    ['10 vs 123', '1 2 3'],
  ])
  same([
    ['lower ("AB";"Cd")', '("ab";"cd")'],
    ['"," vs "a,b"', '(enlist "a";enlist "b")'],
    ['"," vs "a,,b"', '(enlist "a";"";enlist "b")'],
  ])
})

describe('list-shaping keywords', () => {
  check([
    ['2 sublist 1 2 3 4', '1 2'],
    ['-2 sublist 1 2 3', '2 3'],
    ['5 sublist 1 2', '1 2'],
    ['1 2 sublist 1 2 3 4', '2 3'],
    ['1 rotate 1 2 3 4', '2 3 4 1'],
    ['-1 rotate 1 2 3', '3 1 2'],
    ['5 rotate 1 2 3', '3 1 2'],
    ['1 rotate 5', "'type"],
  ])
  same([
    ['2 cut til 5', '(0 1;2 3;enlist 4)'],
    ['0 2 cut til 5', '(0 1;2 3 4)'],
  ])
})

describe('words that remain not yet implemented', () => {
  it.each([['sin 1'], ['over'], ['xasc'], ['wavg']])("%s gives 'nyi", (input) => {
    expect(q(input)).toBe("'nyi")
  })
})
