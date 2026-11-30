import { float, type BuiltinTable, type QValue } from '../values'
import { numberColumn, numbersOf } from './aggregates'
import { compareValues } from './compare'

// The non-null numbers of x as a list of plain JavaScript numbers.
const numbersIn = (x: QValue): number[] => numbersOf(x).numbers

// med x as q defines it: sort the numbers (nulls first), then average the items at the two middle positions.
// A null among those two is skipped by the average, so 3 0N 1 has the median 1.
function median(x: QValue): QValue {
  const sorted = [...numberColumn(x).numbers].sort(compareValues) // copy first so x is not changed
  const low = Math.floor(0.5 * (sorted.length - 1))
  const high = Math.floor(0.5 * sorted.length)
  const middle = sorted.slice(low, high + 1).filter((n) => !Number.isNaN(n))
  return float(middle.length === 0 ? NaN : middle.reduce((a, b) => a + b, 0) / middle.length)
}

// The population variance: the average squared distance from the mean.
function variance(numbers: number[]): number {
  const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length
  return numbers.reduce((total, n) => total + (n - mean) ** 2, 0) / numbers.length
}

export const statsBuiltins: BuiltinTable = {
  med: { monad: median },
  var: { monad: (x) => float(variance(numbersIn(x))) },
  dev: { monad: (x) => float(Math.sqrt(variance(numbersIn(x)))) },
}
