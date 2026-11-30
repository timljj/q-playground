import { describe, it, expect } from 'vitest'
import { q } from './helpers'
import { createSession, runScript, type QKeyed, type QTable, type QValue, type QVector } from '../src/q'
import { tradeTable, quoteTable } from '../src/q/sampleData'

// Run a script and return the value of its last statement (fails the test on error).
function value(src: string, session = createSession()): QValue {
  const last = runScript(src, session).at(-1)
  if (!last || last.kind !== 'value' || !last.value) throw new Error(`no value for ${src}: ${last?.error}`)
  return last.value
}
const table = (src: string): QTable => value(src) as QTable
const col = (t: QTable, name: string): QVector => t.cols[t.names.indexOf(name)] as QVector

const trade = tradeTable()
const tradeRows = (col(trade, 'sym').items as string[]).map((sym, i) => ({
  sym,
  price: col(trade, 'price').items[i] as number,
  size: col(trade, 'size').items[i] as number,
}))

describe('select', () => {
  it('selects everything with no columns', () => {
    expect(q('(select from trade)~trade')).toBe('1b')
  })
  it('selects named columns in order', () => {
    const t = table('select sym,price from trade')
    expect(t.names).toEqual(['sym', 'price'])
    expect(col(t, 'sym')).toEqual(col(trade, 'sym'))
  })
  it('filters with one where clause', () => {
    const t = table('select from trade where sym=`AAPL')
    const expected = tradeRows.filter((r) => r.sym === 'AAPL')
    expect(col(t, 'sym').items).toEqual(expected.map((r) => r.sym))
    expect(col(t, 'size').items).toEqual(expected.map((r) => r.size))
  })
  it('applies comma-separated where clauses one after another', () => {
    const t = table('select from trade where sym=`AAPL, size>100')
    const expected = tradeRows.filter((r) => r.sym === 'AAPL' && r.size > 100)
    expect(expected.length).toBeGreaterThan(0)
    expect(col(t, 'size').items).toEqual(expected.map((r) => r.size))
    expect(q('(select from trade where sym=`AAPL, size>100)~select from (select from trade where sym=`AAPL) where size>100')).toBe('1b')
  })
  it('groups with by into a keyed table', () => {
    const k = value('select max price by sym from trade where size>100') as QKeyed
    expect(k.tag).toBe('keyed')
    expect(k.key.names).toEqual(['sym'])
    expect(k.value.names).toEqual(['price'])
    const rows = tradeRows.filter((r) => r.size > 100)
    const syms = [...new Set(rows.map((r) => r.sym))].sort() // q sorts by-groups ascending by key
    expect(col(k.key, 'sym').items).toEqual(syms)
    expect(col(k.value, 'price').items).toEqual(
      syms.map((s) => Math.max(...rows.filter((r) => r.sym === s).map((r) => r.price))),
    )
  })
  it('names columns with name:expression', () => {
    const t = table('select mx:max price from trade')
    expect(t.names).toEqual(['mx'])
    expect(col(t, 'mx').items).toEqual([Math.max(...tradeRows.map((r) => r.price))])
  })
  it('keeps the source column name for an unnamed aggregate', () => {
    expect(table('select max price from trade').names).toEqual(['price'])
  })
  it('computes expression columns row by row', () => {
    const t = table('select dbl:size*2 from trade')
    expect(col(t, 'dbl').items).toEqual(tradeRows.map((r) => r.size * 2))
  })
  it('broadcasts an aggregate next to a vector column', () => {
    const t = table('select sym, top:max price from trade')
    expect(new Set(col(t, 'top').items).size).toBe(1)
    expect(col(t, 'top').items).toHaveLength(20)
  })
  it('summarizes each group with by and several columns', () => {
    const k = value('select n:count price, hi:max size by sym from trade') as QKeyed
    expect(k.value.names).toEqual(['n', 'hi'])
    expect((col(k.value, 'n').items as number[]).reduce((a, b) => a + b, 0)).toBe(20)
  })
  it('keeps the last row of each group when no columns are given', () => {
    const k = value('select by sym from trade') as QKeyed
    expect(k.key.names).toEqual(['sym'])
    expect(k.value.names).toEqual(['time', 'price', 'size'])
  })
  it('returns an empty table when nothing matches', () => {
    const t = table('select from trade where size>100000')
    expect(t.names).toEqual(trade.names)
    expect(t.cols.every((c) => (c as QVector).items.length === 0)).toBe(true)
  })
  it('reports errors with q codes', () => {
    expect(q('select foo from trade')).toBe("'foo")
    expect(q('select from nope')).toBe("'nope")
    expect(q('select from trade where size')).toBe("'type")
    expect(q('select from 5')).toBe("'type")
    expect(q('select a from')).toBe("'parse")
  })
})

describe('update', () => {
  const quote = quoteTable()
  it('adds a computed float column', () => {
    const t = table('update mid:(bid+ask)%2 from quote')
    expect(t.names).toEqual([...quote.names, 'mid'])
    const bids = col(quote, 'bid').items as number[]
    const asks = col(quote, 'ask').items as number[]
    const mid = col(t, 'mid')
    expect(mid.type).toBe('float')
    mid.items.forEach((m, i) => expect(m).toBeCloseTo((bids[i] + asks[i]) / 2, 10))
  })
  it('changes only the rows matching where', () => {
    const t = table('update size:0 from trade where sym=`AAPL')
    const sizes = col(t, 'size').items as number[]
    expect(sizes).toEqual(tradeRows.map((r) => (r.sym === 'AAPL' ? 0 : r.size)))
    expect(col(t, 'price')).toEqual(col(trade, 'price'))
  })
  it('fills non-matching rows of a new column with nulls', () => {
    const t = table('update big:1 from trade where size>100')
    expect(col(t, 'big').items.map((v) => (Number.isNaN(v as number) ? null : v))).toEqual(
      tradeRows.map((r) => (r.size > 100 ? 1 : null)),
    )
  })
  it('evaluates the new column only over the matching rows', () => {
    const t = table('update total:sum size from trade where sym=`AAPL')
    const aaplTotal = tradeRows.filter((r) => r.sym === 'AAPL').reduce((a, r) => a + r.size, 0)
    const totals = col(t, 'total').items as number[]
    expect(totals.filter((v) => v === aaplTotal)).toHaveLength(tradeRows.filter((r) => r.sym === 'AAPL').length)
  })
  it('leaves the session variable alone when the table is an expression', () => {
    const session = createSession()
    runScript('update mid:(bid+ask)%2 from quote', session)
    expect((session.globals.get('quote') as QTable).names).toEqual(quote.names)
  })
  it('modifies the session variable in place when given a symbol', () => {
    const session = createSession()
    const result = value('update mid:(bid+ask)%2 from `quote', session)
    expect(result).toEqual({ tag: 'atom', type: 'symbol', value: 'quote' })
    expect((session.globals.get('quote') as QTable).names).toContain('mid')
    expect(q('count quote', session)).toBe('20')
  })
  it('reports an unknown table symbol', () => {
    expect(q('update a:1 from `nope')).toBe("'nope")
  })
  it('applies update with by per group', () => {
    expect(q('update a:count i by sym from trade')).not.toMatch(/^'/)
  })
})

describe('exec', () => {
  it('returns a vector for a single column', () => {
    expect(value('exec price from trade')).toEqual(col(trade, 'price'))
  })
  it('returns an atom for a single aggregate', () => {
    expect(q('exec max size from trade')).toBe(String(Math.max(...tradeRows.map((r) => r.size))))
  })
  it('returns a dict for several columns', () => {
    const d = value('exec sym,size from trade')
    expect(d.tag).toBe('dict')
    if (d.tag !== 'dict') return
    expect(d.keys).toEqual({ tag: 'vector', type: 'symbol', items: ['sym', 'size'] })
    expect(d.values).toEqual({ tag: 'list', items: [col(trade, 'sym'), col(trade, 'size')] })
  })
  it('respects where', () => {
    expect((value('exec size from trade where sym=`GOOG') as QVector).items).toEqual(
      tradeRows.filter((r) => r.sym === 'GOOG').map((r) => r.size),
    )
  })
  it('groups an exec with by into a dict', () => {
    expect(q('exec count i by sym from trade')).toBe('AAPL| 8\nGOOG| 6\nMSFT| 6')
  })
})
