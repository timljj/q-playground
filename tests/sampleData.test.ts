import { describe, it, expect } from 'vitest'
import { tradeTable, quoteTable } from '../src/q/sampleData'
import { createSession } from '../src/q'
import { count, toItems, type QVector } from '../src/q/values'

// Pull one column out of a table by name.
const column = (t: ReturnType<typeof tradeTable>, name: string): QVector => t.cols[t.names.indexOf(name)] as QVector

describe('sample trade table', () => {
  const trade = tradeTable()
  it('has the documented columns and about 20 rows', () => {
    expect(trade.names).toEqual(['time', 'sym', 'price', 'size'])
    expect(count(trade)).toBe(20)
  })
  it('uses the documented column types', () => {
    expect(trade.cols.map((c) => (c as QVector).type)).toEqual(['time', 'symbol', 'float', 'long'])
  })
  it('contains only AAPL, MSFT and GOOG, all of them', () => {
    expect(new Set(column(trade, 'sym').items)).toEqual(new Set(['AAPL', 'MSFT', 'GOOG']))
  })
  it('has sizes both above and not above 100 so filters are interesting', () => {
    const sizes = column(trade, 'size').items as number[]
    expect(sizes.some((s) => s > 100)).toBe(true)
    expect(sizes.some((s) => s <= 100)).toBe(true)
  })
  it('has non-decreasing times', () => {
    const times = column(trade, 'time').items as number[]
    expect(times.every((t, i) => i === 0 || t >= times[i - 1])).toBe(true)
  })
  it('is deterministic', () => {
    expect(tradeTable()).toEqual(trade)
  })
})

describe('sample quote table', () => {
  const quote = quoteTable()
  it('has the documented columns and about 20 rows', () => {
    expect(quote.names).toEqual(['time', 'sym', 'bid', 'ask', 'bsize', 'asize'])
    expect(count(quote)).toBe(20)
  })
  it('has float prices and long sizes', () => {
    expect(quote.cols.map((c) => (c as QVector).type)).toEqual(['time', 'symbol', 'float', 'float', 'long', 'long'])
  })
  it('always has ask above bid', () => {
    const bids = column(quote, 'bid').items as number[]
    const asks = column(quote, 'ask').items as number[]
    expect(bids.every((b, i) => b < asks[i])).toBe(true)
  })
  it('is deterministic', () => {
    expect(quoteTable()).toEqual(quote)
  })
})

describe('session sample tables', () => {
  it('loads trade and quote into a new session', () => {
    const session = createSession()
    expect(session.globals.get('trade')?.tag).toBe('table')
    expect(session.globals.get('quote')?.tag).toBe('table')
  })
  it('gives each session its own copy', () => {
    const a = createSession()
    a.globals.set('trade', toItems(tradeTable())[0])
    expect(createSession().globals.get('trade')?.tag).toBe('table')
  })
})
