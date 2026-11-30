// Round A verification tests: each one states real q behaviour, quoted from code.kx.com,
// and fails today. Where a test checks a result with ~ (match), the right side is the
// value the q docs show, written as a q literal so the test does not depend on display details.
import { describe, expect, it } from 'vitest'
import { q } from '../helpers'

// Passes when q's ~ says the two expressions give identical values.
const matchQ = (actual: string, expected: string): void => {
  expect(q(`(${actual})~(${expected})`)).toBe('1b')
}

describe('find (?) on a general list', () => {
  // https://code.kx.com/q/ref/find/ : u:("abcde";10 2 -6;(2 3;`ab)); u?10 2 -6 is 1 and u?"abcde" is 0,
  // because "items of x are matched with the whole of y". Today each item of y is looked up separately.
  it('matches a whole list item', () => {
    expect(q('(1 2;3 4)?3 4')).toBe('1') // today: 2 2
  })
  it('finds the doc example items', () => {
    const u = 'u:("abcde";10 2 -6;(2 3;`ab))'
    expect(q(`${u};u?10 2 -6`)).toBe('1') // today: 3 3 3
    expect(q(`${u};u?"abcde"`)).toBe('0') // today: 3 3 3 3 3
  })
  it('is right-atomic for a simple x and a nested y', () => {
    // Same page: "the result corresponds to y item-by-item; i.e. Find is right-atomic."
    matchQ('10 20 30?(10 30;20)', '(0 2;1)') // today: 3 1
  })
})

describe('drop (_) forms', () => {
  // https://code.kx.com/q/ref/drop/
  it('drops leading entries of a dictionary', () => {
    expect(q('1 _ `a`b`c!1 2 3')).toBe('b| 2\nc| 3') // today: 'type
  })
  it('drops the item at an index (x a list, y an index)', () => {
    expect(q('0 1 2 3 4 5 6 7 8_5')).toBe('0 1 2 3 4 6 7 8') // today: 'type
  })
  it('drops keys given on the left from a dictionary', () => {
    expect(q('`a _ `a`b`c!1 2 3')).toBe('b| 2\nc| 3') // today: 'type
    expect(q('`a`b _ `a`b`c!1 2 3')).toBe('c| 3') // today: 'type
  })
  it('drops columns from a table', () => {
    matchQ('`a`b _ ([]a:1 2 3;b:4 5 6;c:`d`e`f)', '([]c:`d`e`f)') // today: 'type
  })
  it('cuts a table at row indexes', () => {
    // https://code.kx.com/q/ref/cut/ : "y is a list or table"; ts:0 3 _ t; ts 1 holds rows 3 and 4.
    matchQ('(0 3 _ ([]a:til 5;b:`a`b`c`d`e)) 1', '([]a:3 4;b:`d`e)') // today: 'type
  })
})

describe('amend @[x;i;f;y] and .[x;i;f;y]', () => {
  // https://code.kx.com/q/ref/amend/ : "Indices results are accumulated when repeated",
  // example @[(0 1 2;1 2 3 4;7 8 9);1 1;2*]. Today the second application overwrites the first.
  it('applies f again for a repeated index', () => {
    expect(q('@[1 2 3;0 0;+;1]')).toBe('3 2 3') // today: 2 2 3
    matchQ('@[(0 1 2;1 2 3 4;7 8 9);1 1;{2*x}]', '(0 1 2;4 8 12 16;7 8 9)') // today: (0 1 2;2 4 6 8;7 8 9)
  })
  it('accepts : (assign) as the function', () => {
    // https://code.kx.com/q/ref/assign/ ("Colon as a value"): @[1 2 3 4 5; 2; :; 6] is 1 2 6 4 5.
    // Amend also documents the form .[d; i; :; y]: "If v is Assign (:) each item ... is replaced".
    expect(q('@[1 2 3 4 5; 2; :; 6]')).toBe('1 2 6 4 5') // today: 'parse
  })
})

describe('assignment', () => {
  // https://code.kx.com/q/ref/assign/
  it('applies the operator item by item in a compound indexed assignment', () => {
    // Doc example: s:("the";"quick";"brown";"fox"); s[1 2],:("er";"ish").
    // Today x[i] , y joins the two lists instead of joining item to item, giving 'length.
    const setup = 's:("the";"quick";"brown";"fox");s[1 2],:("er";"ish")'
    expect(q(`${setup};s~("the";"quicker";"brownish";"fox")`)).toBe('1b') // today: 'length
  })
  it('uses the identity of the operator when the name is undefined', () => {
    // "If x is undefined, the identity element for op is used as a default." Example: bar+:1 gives bar 1.
    expect(q('bar+:1;bar')).toBe('1') // today: 'bar
  })
})

describe(':: inside a lambda when the name is an argument or a local', () => {
  // https://code.kx.com/q/basics/function-notation/ : assignments with :: are global "unless the
  // name assigned is an argument or already defined as a local". Today :: always sets the global.
  it('assigns the argument, not the global', () => {
    expect(q('b:42;{[a;b]b::99;a+b}[10;20]')).toBe('109') // today: 30
    expect(q('b:42;{[a;b]b::99;a+b}[10;20];b')).toBe('42') // today: 99
  })
  it('assigns an existing local, not the global', () => {
    expect(q('b:42;{b:x=y;b::99;x+b}[10;20]')).toBe('109') // today: 10
    expect(q('b:42;{b:x=y;b::99;x+b}[10;20];b')).toBe('42') // today: 99
  })
})

describe('each on a dictionary keeps the keys', () => {
  // https://code.kx.com/q/ref/maps/ : Each applies "item-wise to a dictionary"; (count')d is a dict.
  // https://code.kx.com/q/ref/group/ : count each group "mississippi" is m| 1, i| 4, s| 4, p| 2.
  // Today `'` keeps the keys but the keyword `each` returns only the values.
  it('count each group', () => {
    expect(q('count each group "mississippi"')).toBe('m| 1\ni| 4\ns| 4\np| 2') // today: 1 4 4 2
  })
  it('first each group', () => {
    expect(q('first each group "mississippi"')).toBe('m| 0\ni| 1\ns| 2\np| 8') // today: 0 1 2 8
  })
  it('reverse each d', () => {
    // https://code.kx.com/q/ref/reverse/ : reverse each d gives a| 3 2 1, b| z y x
    matchQ('reverse each `a`b!(1 2 3;"xyz")', '`a`b!(3 2 1;"zyx")') // today: a plain list
  })
})

describe("each prior (':)", () => {
  // https://code.kx.com/q/ref/maps/ : (-':) `S`J`C!1952 1954 1960 gives S| 1952, J| 2, C| 6.
  it('keeps the keys of a dictionary', () => {
    matchQ("(-':) `S`J`C!1952 1954 1960", '`S`J`C!1952 2 6') // today: 1952 2 6
  })
  // Same page: "The Each Parallel map takes a unary value as argument"; v1':[list] is the same as
  // v1 peach list. Today a unary function with ': reports 'rank.
  it('is each parallel for a unary function', () => {
    expect(q("{x*2}':[1 2 3]")).toBe('2 4 6') // today: 'rank
  })
})

describe('over and scan', () => {
  // https://code.kx.com/q/ref/accumulators/ : {x+y*z}\[1000;5 10 15 20;2 3 4 5] is 1010 1040 1100 1200,
  // and "The result of v/[x;y;z] is simply the last item". Today any rank above 2 reports 'rank.
  it('scans a ternary function', () => {
    expect(q('{x+y*z}\\[1000;5 10 15 20;2 3 4 5]')).toBe('1010 1040 1100 1200') // today: 'rank
  })
  it('folds a ternary function', () => {
    expect(q('{x+y*z}/[1000;5 10 15 20;2 3 4 5]')).toBe('1200') // today: 'rank
  })
  it('takes a variable as the left argument of a derived function', () => {
    // https://code.kx.com/q/basics/application/ : "Functions derived by applying an iterator postfix
    // have infix syntax". `a` is a noun, so a{x+y}/1 2 3 is the seeded fold, like 10{x+y}/1 2 3.
    expect(q('a:10;a{x+y}/1 2 3')).toBe('16') // today: 'type
  })
  it('gives an empty result for +\\ of an empty list, like sums', () => {
    // https://code.kx.com/q/ref/sum/ : sums is "a uniform function, equivalent to +\". A uniform
    // result has the same count as the argument, and the playground's sums 0#0 is already `long$().
    expect(q('count (+\\)0#0')).toBe('0') // today: 1 (+\ returns the atom 0)
  })
})

describe('projection by leaving out the right argument', () => {
  // https://code.kx.com/q/basics/application/ : double:2* then double 5 gives 10.
  it('assigns an operator projection', () => {
    expect(q('dbl:2*;dbl 5')).toBe('10') // today: 'parse
  })
  // https://code.kx.com/q/ref/accumulators/ : inc\[105>;100] gives 100 101 102 103 104 105.
  it('accepts a projection as a bracket argument', () => {
    expect(q('inc:{1+x};inc\\[105>;100]')).toBe('100 101 102 103 104 105') // today: 'parse
  })
})

describe('running and aggregate keywords with nulls', () => {
  it('sums treats nulls as zero', () => {
    // https://code.kx.com/q/ref/sum/ : sums 2 3 0N 7 is 2 5 5 12 ("Nulls are treated as zeros").
    expect(q('sums 2 3 0N 7')).toBe('2 5 5 12') // today: 2 5 0N 0N
  })
  it('avgs keeps one result per item', () => {
    // https://code.kx.com/q/ref/avg/ : avgs 1 2 3 0n 4 -0w 0w is 1 1.5 2 2 2.5 -0w 0n.
    // Today the null is dropped, so the result is one item short and misaligned.
    expect(q('avgs 1 2 3 0n 4')).toBe('1 1.5 2 2 2.5') // today: 1 1.5 2 2.5
  })
  it('med follows its documented definition, which keeps nulls', () => {
    // https://code.kx.com/q/ref/med/ : med is equivalent to {avg x (iasc x)@floor .5*-1 0+count x,:()}.
    // For 3 0N 1, iasc puts the null first, so the middle item is 1.
    expect(q('med 3 0N 1')).toBe('1f') // today: 2f
  })
})

describe('all and any', () => {
  // https://code.kx.com/q/ref/all-any/ : domain B G X H I J E F C S P M D Z N U V T, range b except G and S.
  it('accept ints and shorts', () => {
    expect(q('all 1 2 3i')).toBe('1b') // today: 'type
    expect(q('any 0 0 1h')).toBe('1b') // today: 'type
  })
  it('accept temporal values', () => {
    expect(q('all 2000.01.02 2010.01.02')).toBe('1b') // today: 'type
    expect(q('any 2000.01.01')).toBe('0b') // today: 'type
  })
  it('accept strings', () => {
    expect(q('all "YNYN"')).toBe('1b') // today: 'type
  })
})

describe('where', () => {
  // https://code.kx.com/q/ref/where/
  it('returns keys for a boolean dictionary', () => {
    expect(q('where `a`b`c!101b')).toBe('`a`c') // today: 'type
  })
  it('repeats keys for a dictionary of counts', () => {
    expect(q('d:`amr`ibm`msft!2 3 1;where d')).toBe('`amr`amr`ibm`ibm`ibm`msft') // today: 'type
  })
  it('accepts an int vector of counts (round A & with round B types)', () => {
    // "a vector of non-negative integers": not only longs.
    expect(q('where 1 0 2i')).toBe('0 2 2') // today: 'type
  })
})

describe('asc', () => {
  // https://code.kx.com/q/ref/asc/
  it('sorts a dictionary by its values', () => {
    expect(q('asc `a`b`c!2 1 3')).toBe('b| 1\na| 2\nc| 3') // today: 'type
  })
  it('sorts a nested list lexicographically', () => {
    matchQ('asc ("bat";"dog";"cow";"cat")', '("bat";"cat";"cow";"dog")') // today: 'type
  })
  it('sorts a mixed list within datatype', () => {
    matchQ('asc (1;1b;"b";2009.01.01;"a";0)', '(1b;0;1;"a";"b";2009.01.01)') // today: 'type
  })
})

describe('other keywords on dictionaries and tables', () => {
  it('distinct returns the distinct rows of a table', () => {
    // https://code.kx.com/q/ref/distinct/ : "For a table, its distinct rows are returned."
    matchQ('distinct ([]a:1 2 1;b:2 3 2;c:"aba")', '([]a:1 2;b:2 3;c:"ab")') // today: 'type
  })
  it('sublist takes items from a dictionary and a table', () => {
    // https://code.kx.com/q/ref/sublist/ : 2 sublist `a`b`c!(...) gives 2 keys; -3 sublist sp gives the last rows.
    expect(q('2 sublist `a`b`c!1 2 3')).toBe('a| 1\nb| 2') // today: 'type
    matchQ('-2 sublist ([]a:1 2 3)', '([]a:2 3)') // today: 'type
  })
  it('rotate rotates the rows of a table', () => {
    // https://code.kx.com/q/ref/rotate/ : 1 rotate ([]a:1 2 3;b:"xyz") gives rows 2 y, 3 z, 1 x.
    matchQ('1 rotate ([]a:1 2 3;b:"xyz")', '([]a:2 3 1;b:"yzx")') // today: 'type
  })
  it('like applies to a dictionary of symbols', () => {
    // https://code.kx.com/q/ref/like/ : (`a`b`c!`quick`brown`fox)like "brown" is a dict of 010b.
    matchQ('(`a`b`c!`quick`brown`fox)like "brown"', '`a`b`c!010b') // today: 'type
  })
  it('fill (^) fills a dictionary from another', () => {
    // https://code.kx.com/q/ref/fill/ : (`a`b`c!1 2 3)^`b`c!0N 30 is a| 1, b| 2, c| 30.
    matchQ('(`a`b`c!1 2 3)^`b`c!0N 30', '`a`b`c!1 2 30') // today: 'nyi
  })
})

describe('cross', () => {
  // https://code.kx.com/q/ref/cross/ : cross is equivalent to {raze x,/:\:y}, so list items are joined.
  it('joins list items instead of nesting them', () => {
    matchQ('(1 2;3 4) cross (5 6;7 8)', '(1 2 5 6;1 2 7 8;3 4 5 6;3 4 7 8)') // today: pairs of lists
  })
  it('crosses three lists with cross/', () => {
    matchQ(
      '(cross/)(2 3;10;"abc")',
      '((2;10;"a");(2;10;"b");(2;10;"c");(3;10;"a");(3;10;"b");(3;10;"c"))',
    ) // today: nested pairs
  })
  it('crosses two tables', () => {
    matchQ('([]s:`IBM`MSFT)cross([]v:1 2)', '([]s:`IBM`IBM`MSFT`MSFT;v:1 2 1 2)') // today: a list of rows
  })
})

describe('string', () => {
  // https://code.kx.com/q/ref/string/ : "string is an atomic function and iterates through dictionaries".
  it('makes one string per char of a string (not a no-op)', () => {
    // Doc: string "cat" gives ,"c" ,"a" ,"t" with the comment "not the no-op you might expect".
    matchQ('string "cat"', '(enlist "c";enlist "a";enlist "t")') // today: "cat"
  })
  it('makes strings of the values of a dictionary', () => {
    matchQ('string `a`b`c!2002 2004 2010', '`a`b`c!("2002";"2004";"2010")') // today: 'type
  })
})

describe('key of a vector', () => {
  // https://code.kx.com/q/ref/key/ : "Where x is a vector returns the name of its type as a symbol."
  it('names the type', () => {
    expect(q('key 1 2 3')).toBe('`long') // today: 'type
    expect(q('key 0#5')).toBe('`long') // today: 'type
  })
})

describe('not on chars and temporal values', () => {
  // https://code.kx.com/q/ref/not/ : "Applies to all data types except symbol".
  it('works on dates and times', () => {
    expect(q('not 2000.01.01 2020.06.30')).toBe('10b') // today: 'type
    expect(q('not 00:00:00')).toBe('1b') // today: 'type
  })
  it('works on chars (only the char with code 0 is zero)', () => {
    expect(q('not "abc"')).toBe('000b') // today: 'type
  })
})

describe('div result types', () => {
  // https://code.kx.com/q/ref/div/ : "Except for char, byte, short, and real, preserves the type of the
  // first argument. The exceptions get converted to ints." Examples: 7f div 2 is 3f, 7h div 3 is 2i.
  it('keeps a float left argument', () => {
    expect(q('7f div 2')).toBe('3f') // today: 3
  })
  it('gives an int for a short left argument', () => {
    expect(q('7h div 3')).toBe('2i') // today: 2
  })
})

describe('within with list bounds', () => {
  // https://code.kx.com/q/ref/within/ : "y is a pair of lower and upper bounds, or a pair of lists of
  // lower and upper bounds that conform to x". 5 within (1 2 6;3 5 7) is 010b.
  it('compares an atom with per-item bounds', () => {
    expect(q('5 within (1 2 6;3 5 7)')).toBe('010b') // today: 'type
  })
  it('compares a list with per-item bounds', () => {
    expect(q('2 5 6 within (1 2 6;3 5 7)')).toBe('111b') // today: 'type
  })
})

describe('ss with pattern characters', () => {
  // https://code.kx.com/q/ref/ss/ : s:"toronto ontario"; s ss "[ir]o" is 2 13 and s ss "t?r" is 0 10.
  // The builder chose plain-text only, but the docs show ? and [] patterns working.
  it('supports a [] char class', () => {
    expect(q('"toronto ontario" ss "[ir]o"')).toBe('2 13') // today: `long$()
  })
  it('supports ? for any char', () => {
    expect(q('"toronto ontario" ss "t?r"')).toBe('0 10') // today: `long$()
  })
})

describe('sv and vs with mixed radix', () => {
  // https://code.kx.com/q/ref/vs/ : 24 60 60 vs 3805 is 1 3 25.
  it('vs splits into mixed-radix digits', () => {
    expect(q('24 60 60 vs 3805')).toBe('1 3 25') // today: 'type
  })
  // https://code.kx.com/q/ref/sv/ : 0 24 60 60 sv 2 3 5 7 is 183907 ("the first number is not used").
  it('sv evaluates mixed-radix digits', () => {
    expect(q('0 24 60 60 sv 2 3 5 7')).toBe('183907') // today: 'type
  })
})
