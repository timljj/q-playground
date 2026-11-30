import { describe } from 'vitest'
import { check } from './util'

describe('index assignment', () => {
  check([
    ['a:1 2 3;a[0]:5;a', '5 2 3'],
    ['a:1 2 3;a[0 1]:9;a', '9 9 3'],
    ['a:1 2 3;a[0 1]:7 8;a', '7 8 3'],
    ['a:1 2 3;a[2]:4;a', '1 2 4'],
    ['a:1 2 3;a[3]:4', "'length"],
    ['a:1 2 3;a[-1]:4', "'length"],
    ['a:1 2 3;a[0]:1.5', "'type"],
    ['a:1 2 3;a[0]:`x', "'type"],
    ['a:1 2 3;a[0 1]:1 2 3', "'length"],
    ['a:1.5 2.5;a[1]:7f;a', '1.5 7'],
    ['s:"abc";s[1]:"X";s', '"aXc"'],
    ['l:(1;`a;"x");l[1]:5;l', '1\n5\n"x"'],
    ['l:(1;`a);l[1]:2;l', '1 2'],
    ['l:(1;`a);l[1]:2;type l', '7h'],
    ['m:(1 2;3 4);m[1;0]:9;m', '1 2\n9 4'],
    ['m:(1 2;3 4);m[1]:7 7;m', '1 2\n7 7'],
    ['nope[0]:1', "'nope"],
    ['a:5;a[0]:1', "'type"],
    ['d:`a`b!1 2;d[`a]:10;d~`a`b!10 2', '1b'],
    ['d:`a`b!1 2;d[`c]:3;d~`a`b`c!1 2 3', '1b'],
    ['d:`a`b!1 2;d[`a`b]:5 6;d~`a`b!5 6', '1b'],
  ])
})

describe('compound assignment', () => {
  check([
    ['x:5;x+:1;x', '6'],
    ['x:5;x-:2;x', '3'],
    ['x:2;x*:3;x', '6'],
    ['x:10;x%:4;x', '2.5'],
    ['x:1 2;x,:3;x', '1 2 3'],
    ['x:1 2;x+:1 2;x', '2 4'],
    ['a:1 2 3;a[0]+:1;a', '2 2 3'],
    ['a:1 2 3;a[0 2]*:10;a', '10 2 30'],
    ['a:(1 2;3);a[0],:5;a', '1 2 5\n3'],
    ['y+:1;y', '1'], // an undefined name starts from the identity of +
    ['y&:1', "'y"], // & has no identity here, so the name is undefined
    ['x:5;x+:`a', "'type"],
    ['f:{x+:1;x};f 4', '5'],
  ])
})

describe('global assignment ::', () => {
  check([
    ['a::5;a', '5'],
    ['f:{a::x};f 7;a', '7'],
    ['g:{b::x+1;b};g 1', '2'],
    ['g:{b::x+1;b};g 1;b', '2'],
    ['f:{y:x;y};f 3;y', "'y"],
  ])
})
