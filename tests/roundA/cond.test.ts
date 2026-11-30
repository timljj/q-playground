import { describe, expect, it } from 'vitest'
import { q } from '../helpers'
import { check, same } from './util'

describe('cond $[c;t;f]', () => {
  check([
    ['$[1b;10;20]', '10'],
    ['$[0b;10;20]', '20'],
    ['$[0;1;2]', '2'],
    ['$[5;1;2]', '1'],
    ['$[-1;1;2]', '1'],
    ['$[0.0;1;2]', '2'],
    ['$[`a;1;2]', '1'],
    ['$[3>2;"yes";"no"]', '"yes"'],
    ['$[1b;$[0b;1;2];3]', '2'],
    ['{$[x>0;1;x<0;-1;0]}each 3 -9 0', '1 -1 0'],
  ])
  check([
    ['$[0b;1;1b;2;3]', '2'],
    ['$[0b;1;0b;2;3]', '3'],
    ['$[1b;1;1b;2;3]', '1'],
    ['$[0b;1;0b;2;0b;3;4]', '4'],
  ])
  same([['$[0b;1;0b;2]', '(::)'], ['$[1b;1;0b;2]', '1']])
  check([
    ['$[1 2;1;2]', "'type"],
    ['$[1+`a;1;2]', "'type"],
    ['$[1b;1]', "'type"],
  ])
})

describe('cond is lazy', () => {
  check([
    ['$[1b;7;undefinedname]', '7'],
    ['$[0b;undefinedname;8]', '8'],
    ['$[1b;x:1;x:2];x', '1'],
    ['$[0b;y:1;z:2];y', "'y"],
    ['f:{$[x<1;1;x*f x-1]};f 5', '120'],
    ['f:{$[x<1;1;x*f x-1]};f 0', '1'],
  ])
  it('evaluates the test first and only one branch', () => {
    expect(q('n:0;$[1b;n:1;n:2];n')).toBe('1')
  })
})
