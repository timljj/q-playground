// Verification tests for rounds B (types and numbers) and C (q-SQL, keyed tables, temporal fields,
// system commands). Each test asserts real q behaviour as documented on code.kx.com and fails today.
// The comment above each group cites the page; "today:" shows what the playground prints now.
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { createSession, runScript, type QValue } from '../../src/q'
import TableView from '../../src/ui/TableView'
import { q } from '../helpers'

// The value of the last statement of a script (for checks on the shape of a result, not its text).
function valueOf(src: string): QValue {
  const results = runScript(src, createSession())
  const last = results[results.length - 1]
  if (last?.kind !== 'value' || !last.value) throw new Error(`no value: ${last?.error ?? 'silent'}`)
  return last.value
}

// ---------- round B: promotion ----------

// https://code.kx.com/q/ref/add/ , /q/ref/subtract/ and /q/ref/multiply/ give the result-type matrix:
// row h, column h is i (and x with h is i). So arithmetic on two shorts gives an int, like booleans do.
describe('short arithmetic promotes to int (Add/Subtract/Multiply type matrix)', () => {
  it('adds two shorts to an int', () => {
    expect(q('1h+1h')).toBe('2i') // today: 2h
  })
  it('multiplies two shorts to an int', () => {
    expect(q('type 2h*3h')).toBe('-6h') // today: -5h
  })
  it('subtracts two shorts to an int', () => {
    expect(q('type 2h-1h')).toBe('-6h') // today: -5h
  })
  it('adds a byte and a short to an int', () => {
    expect(q('0x01+1h')).toBe('2i') // today: 2h
  })
})

// https://code.kx.com/q/ref/sum/ and /q/ref/prd/ : domain b g x h i j ... has range i . i i i j ...,
// so sum/sums/prd/prds of shorts (and booleans) give ints; timespans sum to a timespan.
// The same pages: "Nulls are treated as zeros" (sum/sums) and "0N is treated as 1" (prd/prds).
describe('sum, sums, prd and prds follow the documented domain/range table', () => {
  it('sums shorts to an int', () => {
    expect(q('sum 1 2 3h')).toBe('6i') // today: 6h
  })
  it('gives running sums of shorts as ints', () => {
    expect(q('sums 1 2 3h')).toBe('1 3 6i') // today: 1 3 6h
  })
  it('multiplies shorts to an int', () => {
    expect(q('prd 1 2 3h')).toBe('6i') // today: 6 (a long)
  })
  it('gives running products of shorts as ints', () => {
    expect(q('prds 1 2 3h')).toBe('1 2 6i') // today: 1 2 6h
  })
  it('multiplies booleans to an int (doc example prd 101b)', () => {
    expect(q('prd 101b')).toBe('0i') // today: 0
  })
  it('treats a null as zero in sums (doc example)', () => {
    expect(q('sums 2 3 0N 7')).toBe('2 5 5 12') // today: 2 5 0N 0N
  })
  it('treats a null as one in prd (doc example)', () => {
    expect(q('prd 2 3 0N 7')).toBe('42') // today: 0N
  })
  it('treats a null as one in prds (doc example)', () => {
    expect(q('prds 2 3 0N 7')).toBe('2 6 6 42') // today: 2 6 0N 0N
  })
  it('sums timespans to a timespan (range n for domain n)', () => {
    expect(q('sum 0D01 0D02')).toBe('0D03:00:00.000000000') // today: 'type (yet sums 0D01 0D02 works)
  })
})

// ---------- round B: infinity literals ----------

// https://code.kx.com/q/basics/datatypes/ : "0Wh is 32767h", and integer infinities
// "map to int_min+1 and int_max, with 0N as int_min". So the largest short and int literals ARE the infinities.
describe('the largest short and int literals are the infinities', () => {
  it('reads 32767h as 0Wh', () => {
    expect(q('32767h')).toBe('0Wh') // today: 0Nh
  })
  it('reads -32767h as -0Wh', () => {
    expect(q('-32767h')).toBe('-0Wh') // today: 0Nh
  })
  it('reads 2147483647i as 0Wi', () => {
    expect(q('2147483647i')).toBe('0Wi') // today: 0Ni
  })
})

// ---------- round B: cast and tok ----------

// https://code.kx.com/q/ref/cast/ : cast is atomic in its left argument too.
//   `hh`uu`ss$03:55:58.11 -> 3 55 58i ;  (`int;"i";6h)$10 -> 10 10 10i ;  (12h;"m";`date)$42 -> three temporals
describe('cast with a list of types on the left (doc examples)', () => {
  it('extracts several parts at once', () => {
    expect(q('`hh`uu`ss$03:55:58.11')).toBe('3 55 58i') // today: 'type
  })
  it('extracts date and time parts from a timestamp', () => {
    expect(q('`year`dd`mm`hh`uu`ss$2015.10.28D03:55:58')).toBe('2015 28 10 3 55 58i') // today: 'type
  })
  it('accepts a mix of symbol, char and short type names', () => {
    expect(q('(`int;"i";6h)$10')).toBe('10 10 10i') // today: 'type
  })
  it('casts one number to several temporal types', () => {
    expect(q('(12h;"m";`date)$42')).toBe('2000.01.01D00:00:00.000000042\n2003.07m\n2000.02.12') // today: 'type
  })
  it('casts with a short vector of type codes', () => {
    expect(q('12 13 14 16 17 18 19h$42')).toBe(
      '2000.01.01D00:00:00.000000042\n2003.07m\n2000.02.12\n0D00:00:00.000000042\n00:42\n00:00:42\n00:00:00.042',
    ) // today: 'type
  })
})

// https://code.kx.com/q/ref/tok/
describe('tok (doc examples)', () => {
  it('reads each string with its own type letter', () => {
    expect(q('"BXH"$("42";"42";"42")')).toBe('0b\n0x42\n42h') // today: 'type
  })
  it('removes leading and trailing blanks when making a symbol', () => {
    // "Converting a string to a symbol removes leading and trailing blanks."
    expect(q('`$"   IBM   "')).toBe('`IBM') // today: `   IBM   (src/q/builtins/tok.ts keeps the raw text)
  })
  it('reads a time written without separators', () => {
    expect(q('"T"$"123456789"')).toBe('12:34:56.789') // today: 0Nt
  })
  it('reads a timespan written without separators', () => {
    expect(q('"N"$"123456123987654"')).toBe('0D12:34:56.123987654') // today: 0Nn
  })
})

// Extracting a part of a null date or time must give a null. Today the null time/second/minute reach
// BigInt(NaN) in cast.ts (dayNanos), whose RangeError index.ts reports as 'stack; null timespans and
// timestamps give garbage numbers. (Docs: datatypes says integer arithmetic "does check for nulls".)
describe('parts of a null temporal value are null', () => {
  it('gives 0Ni for the hour of a null time', () => {
    expect(q('`hh$0Nt')).toBe('0Ni') // today: 'stack
  })
  it('gives 0Ni for the second of a null second', () => {
    expect(q('`ss$0Nv')).toBe('0Ni') // today: 'stack
  })
  it('gives 0Ni for t.hh when t is a null time', () => {
    expect(q('t:0Nt;t.hh')).toBe('0Ni') // today: 'stack
  })
  it('gives 0Ni for the hour of a null timespan', () => {
    expect(q('`hh$0Nn')).toBe('0Ni') // today: -23i
  })
  it('gives 0Ni for the year of a null timestamp', () => {
    expect(q('`year$0Np')).toBe('0Ni') // today: 1707i
  })
})

// ---------- round B: dates and temporal display ----------

// https://code.kx.com/q/basics/datatypes/ : "The valid date range is 0001.01.01 to 9999.12.31."
// temporal/calendar.ts uses Date.UTC(year, ...), which reads years 0-99 as 1900-1999.
describe('dates in the years 1-99', () => {
  it('reads 0001.01.01 as itself', () => {
    expect(q('0001.01.01')).toBe('0001.01.01') // today: 1901.01.01
  })
  it('counts 0001.01.01 as 730119 days before 2000.01.01', () => {
    expect(q('`int$0001.01.01')).toBe('-730119i') // today: -36159i
  })
  it('reads a year-50 date from text', () => {
    expect(q('"D"$"0050.06.15"')).toBe('0050.06.15') // today: 1950.06.15
  })
})

// https://code.kx.com/q/basics/datatypes/ : "Out-of-range dates and datetimes display as 0000.00.00".
describe('out-of-range dates display as 0000.00.00', () => {
  it('shows a date past 9999.12.31 as 0000.00.00', () => {
    expect(q('2024.01.15+3000000')).toBe('0000.00.00') // today: 10237.10.05
  })
  it('shows one day before the date infinity as 0000.00.00', () => {
    expect(q('0Wd-1')).toBe('0000.00.00') // today: 0NaN.NaN.NaN
  })
})

// The docs do not print a negative minute/second/time, but today's text is not q at all
// (minuteText/secondText/timeText in display/temporal.ts split a negative count per part).
// q writes the sign once in front, as this playground already does for timespans (-0D01:30:00.000000000).
describe('negative minutes, seconds and times', () => {
  it('shows a negative minute with one leading minus', () => {
    expect(q('09:00-09:30')).toBe('-00:30') // today: -1:-30
  })
  it('shows a negative time with one leading minus', () => {
    expect(q('09:00:00.000-09:30:00.000')).toBe('-00:30:00.000') // today: -1:-30:00.000
  })
  it('shows neg of a second with one leading minus', () => {
    expect(q('neg 09:30:00')).toBe('-09:30:00') // today: -10:-30:00
  })
})

// Round B's specialText treats the null symbol and the space char as nulls and prints "0N" for them
// inside tables and dictionaries. q leaves such cells blank (a space is an ordinary character).
describe('null symbols and spaces inside tables and dictionaries', () => {
  it('does not print 0N for a null symbol in a table column', () => {
    expect(q('([] s:`a``b)')).not.toContain('0N') // today: a / 0N / b
  })
  it('does not print 0N for a space in a char column', () => {
    expect(q('([] c:"a b")')).not.toContain('0N') // today: a / 0N / b
  })
  it('does not print 0N for a null symbol dictionary value', () => {
    expect(q('`a`b!`x`')).not.toContain('0N') // today: b| 0N
  })
})

// ---------- round B: temporal arithmetic ----------

// https://code.kx.com/q/ref/subtract/ example:  2000.11.22 - 03:44:55.666  ->  2000.11.21D20:15:04.334000000
// https://code.kx.com/q/ref/add/ matrix: row d, columns u and v give p (date + minute/second is a timestamp).
describe('date with a time of day (Add/Subtract docs)', () => {
  it('subtracts a time from a date (doc example)', () => {
    expect(q('2000.11.22 - 03:44:55.666')).toBe('2000.11.21D20:15:04.334000000') // today: 'type
  })
  it('adds a minute to a date', () => {
    expect(q('2024.01.15+09:30')).toBe('2024.01.15D09:30:00.000000000') // today: 'type
  })
  it('adds a second to a date', () => {
    expect(q('2024.01.15+09:30:15')).toBe('2024.01.15D09:30:15.000000000') // today: 'type
  })
})

// https://code.kx.com/q/basics/comparison/ "Temporal values": a matrix gives the type used when two
// temporal types are compared (timestamp vs date -> timestamp, month vs date -> date, minute vs second -> second,
// timespan vs minute -> timespan, timestamp vs minute -> minute, timestamp vs time -> time).
// Today every mixed temporal comparison is 'type (compare.ts category()), which also breaks common q-SQL.
describe('comparing different temporal types (comparison matrix)', () => {
  it('compares a date with a timestamp', () => {
    expect(q('2024.01.15=2024.01.15D00:00')).toBe('1b') // today: 'type
  })
  it('compares a month with a date', () => {
    expect(q('2024.01m<2024.02.01')).toBe('1b') // today: 'type
  })
  it('compares a minute with a second', () => {
    expect(q('09:30<09:30:01')).toBe('1b') // today: 'type
  })
  it('compares a timespan with a minute (minute converted to timespan)', () => {
    expect(q('0D09:29:01>09:29')).toBe('1b') // today: 'type
  })
  it('compares a timestamp with a minute (timestamp converted to minute)', () => {
    expect(q('2016.09.06D09:29:15=09:29')).toBe('1b') // today: 'type
  })
  it('converts a timestamp to time for within (doc example)', () => {
    expect(q('2024.10.07D20:00:00.000603286 within (13:30:00.000;20:00:00.000)')).toBe('1b') // today: 'type
  })
  it('converts a time to timespan for within (doc example)', () => {
    expect(q('20:00:00.000603286 within (13:30:00.000;20:00:00.000)')).toBe('0b') // today: 'type
  })
  it('filters the time column of trade with minutes', () => {
    expect(q('count select from trade where time within 09:30 09:31')).toBe('7') // today: 'type
  })
  it('reads a vector of clock times with a t suffix (used by the doc example)', () => {
    expect(q('13:30 20:00t')).toBe('13:30:00.000 20:00:00.000') // today: 't
  })
})

// https://code.kx.com/q/ref/til/ : x is "a non-negative integer atom"; example  til 1b  ->  ,0
describe('til with the new integer types', () => {
  it('accepts a boolean (doc example)', () => {
    expect(q('til 1b')).toBe(',0') // today: 'type
  })
  it('accepts an int', () => {
    expect(q('count til 3i')).toBe('3') // today: 'type
  })
})

// ---------- round C: q-SQL ----------

// https://code.kx.com/q/ref/select/ limit expressions: select[n], select[m n], select[order], select[n;order],
// where order is a column with < (ascending) or > (descending).
describe('select[order] without a count', () => {
  it('sorts descending by price', () => {
    expect(q('t:select[>price] from trade\nexec first price from t')).toBe('372.3') // today: 'price
  })
  it('keeps every row when sorting', () => {
    expect(q('count select[<sym] from trade')).toBe('20') // today: 'sym
  })
})

// https://code.kx.com/q/ref/exec/
describe('exec result shapes (doc examples)', () => {
  it('returns a dictionary when the one column is named', () => {
    // "contains multiple columns or assigns a column name, returns a dictionary";  exec amount:qty from sp
    expect(q('exec amount:size from trade where i<2')).toBe('amount| 100 200') // today: 100 200
  })
  it('gives table!list for an unnamed column with a named by', () => {
    // exec sum qty by s:s from sp  / table!list  -- the values are a plain list, not a table
    const value = valueOf('exec sum size by s:sym from trade')
    expect(value.tag).toBe('dict') // today: keyed (a value column named size)
    if (value.tag !== 'dict') return
    expect(value.keys.tag).toBe('table')
    expect(value.values).toEqual({ tag: 'vector', type: 'long', items: [1735, 910, 1065] })
  })
  it('returns a table for by 0b', () => {
    // exec qty, s by 0b from sp  -> a table with columns qty and s
    expect(q('exec size, sym by 0b from trade where i<2')).toBe(q('select size, sym from trade where i<2')) // today: 'length
  })
})

// https://code.kx.com/q/ref/keys/ : "A table passed by reference is updated in place";
//   `sym xkey `trade  ->  `trade ;  keys`trade  ->  `symbol$()
describe('xkey and keys with a table name', () => {
  it('returns the name for xkey by reference', () => {
    expect(q('t:([] sym:`a`b; v:1 2)\n`sym xkey `t')).toBe('`t') // today: 'type
  })
  it('keys the variable in place', () => {
    expect(q('t:([] sym:`a`b; v:1 2)\n`sym xkey `t\nkeys t')).toBe(',`sym') // today: 'type
  })
  it('reads the keys of a table given by name', () => {
    expect(q('keys `trade')).toBe('`symbol$()') // today: 'type
  })
})

// ---------- round C: system commands ----------

// https://code.kx.com/q/basics/syscmds/ : \v lists variables and \f functions; the doc's \v .h output
// leaves out the .h functions (cd, code) that \f .h lists, so functions are not variables for \v.
describe('\\v lists variables, not functions', () => {
  it('omits a lambda', () => {
    expect(q('a:1\nf:{x}\n\\v')).toBe('`a`quote`trade') // today: `a`f`quote`trade
  })
})

describe('\\l error detail', () => {
  it('names the \\l command in its explanation', () => {
    // system.ts writes '... so \l is not available' in a normal string, where \l is just "l".
    expect(q('\\l foo.q')).toContain('\\l') // today: 'nyi (a browser cannot load files, so l is not available)
  })
})

// ---------- round B in the UI: table cells ----------

// q prints table cells without type suffixes; format() already does (int column -> 1, 2), but TableView
// formats each cell as a standalone atom, so the new types show as 1i, 1h, 1.5e and 0x01 in the app.
describe('TableView cells for the new numeric types', () => {
  it('shows int, short, real and byte cells without type decoration', () => {
    const value = valueOf('([] a:1 2i; b:3 4h; c:1.5 2.5e; d:0x0102)')
    if (value.tag !== 'table') throw new Error('expected a table') // narrows the type for TableView's props
    render(createElement(TableView, { value }))
    const cells = screen.getAllByRole('cell').map((cell) => cell.textContent)
    expect(cells).toEqual(['1', '3', '1.5', '01', '2', '4', '2.5', '02']) // today: 1i 3h 1.5e 0x01 ...
  })
})
