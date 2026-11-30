// Final verification before the public push. Each test asserts behaviour documented on code.kx.com
// (or promised by this project's README) and fails today. The comment above each group cites the page;
// "today:" shows what the playground prints now.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSession, runScript } from '../../src/q'
import { q } from '../helpers'

// ---------- deltas keeps one result type ----------

// https://code.kx.com/q/ref/deltas/ : the domain/range table maps B X H -> i, D -> i and P -> n,
// and "the first item of the result being the first item of x" (minus 0). The result is one uniform vector.
describe('deltas gives a uniform vector of the documented range type', () => {
  it('turns shorts into an int vector', () => {
    expect(q('deltas 1 2 4h')).toBe('1 1 2i') // today: a mixed list 1h / 1i / 2i
  })
  it('turns booleans into an int vector', () => {
    expect(q('deltas 101b')).toBe('1 -1 1i') // today: a mixed list 1b / -1i / 1i
  })
  it('turns dates into an int vector (days since 2000.01.01 for the first item)', () => {
    expect(q('deltas 2024.01.01 2024.01.05')).toBe('8766 4i') // today: 2024.01.01 / 4i
  })
  it('turns timestamps into a timespan vector', () => {
    expect(q('deltas 2000.01.01D00:00 2000.01.01D00:01')).toBe('0D00:00:00.000000000 0D00:01:00.000000000')
    // today: a mixed list of a timestamp and a timespan
  })
})

// ---------- arithmetic on empty vectors ----------

// https://code.kx.com/q/ref/add/ : the result type follows the type matrix (j+f is f, h+h is i, d+j is d),
// whatever the length of the operands, so an empty result has that type too.
describe('arithmetic on an empty vector has the matrix result type', () => {
  it('long vector plus a float is an empty float vector', () => {
    expect(q('type 1.5+til 0')).toBe('9h') // today: 7h
  })
  it('short vector plus a short is an empty int vector', () => {
    expect(q('type 1h+0#1h')).toBe('6h') // today: 5h
  })
  it('date plus an empty long vector is an empty date vector', () => {
    expect(q('type 2024.01.01+til 0')).toBe('14h') // today: 7h
  })
})

// ---------- temporal addition and subtraction ----------

// https://code.kx.com/q/ref/add/ result-type matrix: row p, columns u v t give p; row n, column t gives n;
// row u, column v gives v; row t, column u gives t. https://code.kx.com/q/ref/subtract/ has p - u = p.
// (Fix round 2 added date + minute/second; the timestamp, timespan and clock-with-clock cells are still missing.)
describe('timestamps, timespans and clock types combine per the Add/Subtract matrices', () => {
  it('adds a minute to a timestamp', () => {
    expect(q('2024.01.01D00:00+00:30')).toBe('2024.01.01D00:30:00.000000000') // today: 'type
  })
  it('adds a time to a timestamp', () => {
    expect(q('2024.01.01D00:00+00:00:30.000')).toBe('2024.01.01D00:00:30.000000000') // today: 'type
  })
  it('subtracts a minute from a timestamp', () => {
    expect(q('2024.01.01D01:00-00:30')).toBe('2024.01.01D00:30:00.000000000') // today: 'type
  })
  it('adds a time to a timespan, giving a timespan', () => {
    expect(q('type 0D01:00+00:00:01.000')).toBe('-16h') // today: 'type
  })
  it('adds a second to a minute, giving a second', () => {
    expect(q('type 09:30+00:00:01')).toBe('-18h') // today: 'type
  })
  it('adds a minute to a time, giving a time', () => {
    expect(q('type 09:30:00.000+00:01')).toBe('-19h') // today: 'type
  })
})

// ---------- take: reshape and dictionaries ----------

// https://code.kx.com/q/ref/take/ : "Where x is a vector, returns a matrix or higher-dimensional array";
// q)2 3#til 6 gives (0 1 2;3 4 5) and q)2 5#"!" gives two rows of "!!!!!".
describe('take with a vector on the left reshapes', () => {
  it('reshapes a list into rows', () => {
    expect(q('2 3#til 6')).toBe('0 1 2\n3 4 5') // today: 'type
  })
  it('reshapes an atom into rows', () => {
    expect(q('2 5#"!"')).toBe('"!!!!!"\n"!!!!!"') // today: 'type
  })
})

// https://code.kx.com/q/basics/dictsandtables/ ("Taking and dropping from a dictionary", and "where and Find"):
// q)-2#d gives c| 30 / d| 10, q)`b`d#d gives b| 20 / d| 10, and q)d?30 gives `c (reverse lookup).
// Also https://code.kx.com/q/ref/take/ (Dictionary, Keys): `a`b#d returns the entries for those keys.
describe('take and find on a dictionary', () => {
  const d = 'd:`a`b`c`d!10 20 30 10;'
  it('takes the last entries with a negative count', () => {
    expect(q(`${d} -2#d`)).toBe('c| 30\nd| 10') // today: 'type
  })
  it('takes the entries for a list of keys', () => {
    expect(q(`${d} \`b\`d#d`)).toBe('b| 20\nd| 10') // today: 'type
  })
  it('finds the key of the first matching value', () => {
    expect(q(`${d} d?30`)).toBe('`c') // today: 'type
  })
})

// ---------- exec ... by named: table!list display ----------

// https://code.kx.com/q/ref/exec/ : q)exec sum qty by s:s from sp  / table!list  prints one row per key:
//   s |
//   --| ----
//   s1| 1600 ...
// The README advertises this form. Today the value is right but format() prints the whole key table as one
// cell and drops every value after the first, so the console (and the UI, which uses format) shows garbage.
describe('a dictionary whose keys are a table prints one row per key', () => {
  it('shows each group key next to its value', () => {
    const text = q('exec sum size by s:sym from trade')
    expect(text).toMatch(/^AAPL\s*\|\s*1735$/m) // today: "s\n----\nAAPL\nGOOG\nMSFT| 1735"
    expect(text).toMatch(/^GOOG\s*\|\s*910$/m)
    expect(text).toMatch(/^MSFT\s*\|\s*1065$/m)
  })
})

// ---------- performance: grouping is quadratic ----------

// src/q/qsql/grouping.ts groupRows calls toItems(v) (which copies the whole column) once per row, so `by` is
// O(rows^2): 5k rows take ~0.2 s, 20k ~5 s and 100k rows more than 3 minutes in Node (slower on an iPad).
// The same code serves select/exec/update ... by. Linear grouping takes a few milliseconds here.
describe('select ... by stays fast on a larger table', () => {
  it('groups 20 000 rows in well under two seconds', () => {
    const session = createSession()
    runScript('n:20000; big:([] sym:n#`a`b`c`d; v:til n)', session)
    const started = performance.now()
    const result = runScript('select sum v by sym from big', session).at(-1)
    const elapsed = performance.now() - started
    expect(result?.kind).toBe('value')
    expect(elapsed).toBeLessThan(2000) // today: about 5000 ms
  }, 60_000)
})

// ---------- the 'wsfull cap does not cover raze ----------

// README ("Differences from real q"): "Lists longer than 20 million items give 'wsfull ... so a browser tab
// does not crash." raze builds its result without checkLength, so `count raze 6000#enlist til 6000`
// (36M items) runs Node out of memory instead of reporting 'wsfull. Checked here with the cap mocked to
// 10 items (as tests/roundFix1/limitsSmall.test.ts does), so nothing large is allocated.
describe('raze respects the list-length cap', () => {
  afterEach(() => {
    vi.doUnmock('../../src/q/limits')
    vi.resetModules()
  })
  it("reports 'wsfull when the joined result is longer than the cap", async () => {
    vi.resetModules()
    vi.doMock('../../src/q/limits', async () => {
      const { QError } = await import('../../src/q/errors')
      return {
        MAX_LIST_LENGTH: 10,
        checkLength: (length: number): void => {
          if (length > 10) throw new QError('wsfull')
        },
      }
    })
    const { q: qSmallCap } = await import('../helpers')
    expect(qSmallCap('count raze 4#enlist til 4')).toBe("'wsfull") // 16 items; today: 16
    expect(qSmallCap('count raze 3#enlist til 3')).toBe('9') // 9 items fit under the cap
  })
})
