import { QError } from '../errors'
import { isZeroAtom } from '../truth'
import {
  atom, bool, bools, emptyVector, fromItems, isAtom, isNullAtom, long, toItems, vec,
  type BuiltinTable, type QAtom, type QValue, type QVector,
} from '../values'
import { addAtoms, atomwise, divideAtoms, multiplyAtoms, sampleAtom, subtractAtoms, type AtomOp } from './arithmetic'
import { numberColumn } from './aggregates'
import { matches } from './compare'
import { greaterAtoms, lesserAtoms } from './lesserGreater'

// A running fold: each result combines the previous result with the next item, as in +\ or &\.
// The first item starts the fold as it is, so int and short lists keep their type.
function runningFold(x: QValue, op: AtomOp): QValue {
  const items = toItems(x)
  if (isAtom(x) || items.length === 0) return x
  const results: QValue[] = []
  let previous: QValue | undefined
  for (const item of items) {
    previous = previous === undefined ? item : atomwise(previous, item, op)
    results.push(previous)
  }
  return fromItems(results)
}

// Booleans, bytes and shorts add and multiply as ints (1b+1b and 1h+1h are 2i), so a total of them is an int.
function asInts(x: QValue): QValue {
  const narrow = x.tag === 'vector' && ['boolean', 'byte', 'short'].includes(x.type)
  return narrow ? vec('int', (x as QVector).items) : x
}

// A fold to a single value, as in +/ : the empty list gives the identity (0 for +, 1 for *).
function totalFold(x: QValue, op: AtomOp, identity: QAtom): QValue {
  const items = toItems(x)
  return items.reduce<QValue>((total, item) => atomwise(total, item, op), identity)
}

// prd x: the product of the items, where a null counts as 1. The result has the type of the widened items.
function product(x: QValue): QValue {
  const items = replaceNulls(asInts(x), 1)
  const type = items.tag === 'vector' || items.tag === 'atom' ? items.type : 'long'
  return totalFold(items, multiplyAtoms, atom(type, 1))
}

// Each item combined with the one before it. The first item is kept as it is.
function pairwise(x: QValue, op: AtomOp, first: (item: QValue) => QValue): QValue {
  const items = toItems(x)
  if (isAtom(x) || items.length === 0) return x
  return fromItems(items.map((item, i) => (i === 0 ? first(item) : atomwise(item, items[i - 1], op))))
}

// deltas x: each item minus the one before. The result is one uniform vector of the type that subtraction gives
// (shorts, booleans and dates give ints, timestamps give timespans), and the first item is x's first value
// reinterpreted in that type (a date becomes its day count, a timestamp its nanoseconds since 2000).
function deltas(x: QValue): QValue {
  const items = toItems(x)
  // an empty vector gives an empty vector of the type subtraction gives, as a non-empty one does
  if (x.tag === 'vector' && items.length === 0) return emptyVector(subtractAtoms(sampleAtom(x.type), sampleAtom(x.type)).type)
  if (x.tag !== 'vector' || items.length === 0) return pairwise(x, subtractAtoms, (item) => item)
  const rangeType = subtractAtoms(items[0] as QAtom, items[0] as QAtom).type
  const differences = items.slice(1).map((item, i) => subtractAtoms(item as QAtom, items[i] as QAtom).value)
  return vec(rangeType, [x.items[0], ...differences])
}

// differ x: 1b where an item is different from the one before (the first item always counts as different).
function differ(x: QValue): QValue {
  const items = toItems(x)
  return bools(items.map((item, i) => (i === 0 || !matches(item, items[i - 1], true) ? 1 : 0)))
}

// fills x: replace each null with the last non-null item before it (leading nulls stay).
function fills(x: QValue): QValue {
  if (x.tag !== 'vector') return x
  let last: QAtom | undefined
  const filled = x.items.map((value) => {
    const current = atom(x.type, value)
    if (!isNullAtom(current)) last = current
    return (isNullAtom(current) && last ? last : current).value
  })
  return vec(x.type, filled)
}

// avgs x: the running average of the items so far. Nulls stay out of the average
// but their position still gets a result (the average so far).
function avgs(x: QValue): QValue {
  let total = 0
  let seen = 0
  const averages = numberColumn(x).numbers.map((n) => {
    if (!Number.isNaN(n)) {
      total += n
      seen++
    }
    return seen === 0 ? NaN : total / seen
  })
  return vec('float', averages)
}

// x with every null of a numeric vector replaced by the given number (sums treat nulls as 0, prds as 1).
function replaceNulls(x: QValue, replacement: number): QValue {
  const isNumeric = x.tag === 'vector' && typeof x.items[0] === 'number'
  return isNumeric ? vec((x as QVector).type, (x as QVector).items.map((n) => (Number.isNaN(n) ? replacement : n))) : x
}

// The booleans behind all/any: every item must be an atom (a symbol is a type error), non-zero meaning true.
function truthValues(x: QValue): boolean[] {
  return toItems(x).map((item) => {
    if (!isAtom(item)) throw new QError('type')
    return !isZeroAtom(item)
  })
}

export const runningBuiltins: BuiltinTable = {
  sums: { monad: (x) => runningFold(replaceNulls(asInts(x), 0), addAtoms) },
  prds: { monad: (x) => runningFold(replaceNulls(asInts(x), 1), multiplyAtoms) },
  maxs: { monad: (x) => runningFold(x, greaterAtoms) },
  mins: { monad: (x) => runningFold(x, lesserAtoms) },
  prd: { monad: product },
  deltas: { monad: deltas },
  ratios: { monad: (x) => pairwise(x, divideAtoms, (item) => atomwise(item, long(1), divideAtoms)) },
  differ: { monad: differ },
  fills: { monad: fills },
  avgs: { monad: avgs },
  all: { monad: (x) => bool(truthValues(x).every(Boolean)) },
  any: { monad: (x) => bool(truthValues(x).some(Boolean)) },
}
