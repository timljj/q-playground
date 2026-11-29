import { floats, longs, syms, table, vec, type QTable } from './values'

// Everything here is fixed literal data (no randomness) so examples always print the same.

const MARKET_OPEN_MS = 9 * 3_600_000 + 30 * 60_000 // 09:30:00.000 as milliseconds since midnight

// Seconds after the open for each row, turned into q `time` values.
const timesFromOffsets = (secondsAfterOpen: number[]) =>
  vec('time', secondsAfterOpen.map((s) => MARKET_OPEN_MS + s * 1000))

// 20 trades: time, sym, price, size.
export function tradeTable(): QTable {
  return table(
    ['time', 'sym', 'price', 'size'],
    [
      timesFromOffsets([0, 5, 12, 20, 31, 45, 60, 72, 90, 105, 120, 141, 160, 185, 210, 240, 275, 310, 350, 400]),
      syms(['AAPL', 'MSFT', 'GOOG', 'AAPL', 'AAPL', 'MSFT', 'GOOG', 'AAPL', 'MSFT', 'GOOG',
        'AAPL', 'MSFT', 'AAPL', 'GOOG', 'MSFT', 'AAPL', 'GOOG', 'MSFT', 'AAPL', 'GOOG']),
      floats([189.52, 372.1, 141.25, 189.55, 189.6, 372.15, 141.3, 189.48, 372.05, 141.2,
        189.7, 372.25, 189.75, 141.4, 372.3, 189.65, 141.35, 372.2, 189.8, 141.45]),
      longs([100, 200, 150, 300, 50, 120, 80, 250, 400, 60, 500, 90, 130, 220, 75, 310, 140, 180, 95, 260]),
    ],
  )
}

// 20 quotes: time, sym, bid, ask, bsize, asize.
export function quoteTable(): QTable {
  return table(
    ['time', 'sym', 'bid', 'ask', 'bsize', 'asize'],
    [
      timesFromOffsets([2, 8, 15, 25, 38, 50, 66, 80, 95, 110, 130, 150, 170, 195, 225, 260, 300, 340, 380, 420]),
      syms(['AAPL', 'MSFT', 'GOOG', 'AAPL', 'MSFT', 'GOOG', 'AAPL', 'MSFT', 'GOOG', 'AAPL',
        'MSFT', 'GOOG', 'AAPL', 'MSFT', 'GOOG', 'AAPL', 'MSFT', 'GOOG', 'AAPL', 'MSFT']),
      floats([189.5, 372.0, 141.2, 189.52, 372.1, 141.25, 189.55, 372.12, 141.3, 189.6,
        372.2, 141.35, 189.65, 372.25, 141.4, 189.7, 372.3, 141.45, 189.75, 372.35]),
      floats([189.54, 372.08, 141.26, 189.57, 372.16, 141.31, 189.6, 372.19, 141.37, 189.66,
        372.28, 141.42, 189.71, 372.34, 141.47, 189.77, 372.39, 141.52, 189.82, 372.43]),
      longs([100, 200, 300, 150, 250, 100, 400, 120, 180, 220, 90, 310, 140, 260, 130, 75, 210, 160, 95, 280]),
      longs([120, 180, 250, 200, 300, 150, 350, 100, 160, 240, 110, 290, 170, 230, 150, 85, 190, 140, 105, 260]),
    ],
  )
}
