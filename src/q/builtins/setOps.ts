import { QError } from '../errors'
import { checkLength } from '../limits'
import {
  bool, concat, count, emptyVector, fromItems, isAtom, isNullAtom, isTable, list, table, toItems, vec,
  type BuiltinTable, type QAtom, type QValue,
} from '../values'
import { selectRows } from './dictTable'
import { mapAtoms } from './arithmetic'
import { orderAtoms } from './compare'
import { sliceOf } from './slicing'
import { membershipTest } from './keys'
import { distinct } from './sorting'

// The items of x that are (keep = true) or are not (keep = false) in y, in x's order.
function filterByMembership(x: QValue, y: QValue, keep: boolean): QValue {
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('type')
  const isIn = membershipTest(toItems(y))
  const kept = toItems(x).filter((item) => isIn(item) === keep)
  // keep a typed vector typed, even when nothing is left
  return x.tag === 'vector' ? vec(x.type, kept.map((a) => (a as QAtom).value)) : fromItems(kept)
}

// The rows of x repeated once per row of y, and the rows of y cycled once per row of x: the row numbers of x cross y.
function crossRows(xCount: number, yCount: number): { xRows: number[]; yRows: number[] } {
  const rows = Array.from({ length: xCount * yCount }, (_, i) => i)
  return { xRows: rows.map((i) => Math.floor(i / yCount)), yRows: rows.map((i) => i % yCount) }
}

// x cross y: every pairing of an item of x with an item of y, the two joined (as {raze x,/:\:y} does).
// Two tables give one table with the columns of both.
function cross(x: QValue, y: QValue): QValue {
  checkLength(count(x) * count(y)) // refuse a huge result before building it
  if (isTable(x) && isTable(y)) {
    const { xRows, yRows } = crossRows(count(x), count(y))
    const [left, right] = [selectRows(x, xRows), selectRows(y, yRows)]
    return table([...left.names, ...right.names], [...left.cols, ...right.cols])
  }
  const yItems = toItems(y)
  return list(toItems(x).flatMap((a) => yItems.map((b) => concat(a, b))))
}

// One bound-check for one atom: is a from low to high, both included?
function withinAtom(a: QValue, low: QValue, high: QValue): QAtom {
  if (!isAtom(a) || !isAtom(low) || !isAtom(high)) throw new QError('type')
  return bool(orderAtoms(a, low) >= 0 && orderAtoms(a, high) <= 0)
}

// x within (lo;hi): is each atom of x from lo to hi, both included?
// lo and hi may also be lists that conform to x, giving one pair of bounds per item.
function within(x: QValue, bounds: QValue): QValue {
  if ((bounds.tag !== 'vector' && bounds.tag !== 'list') || count(bounds) !== 2) throw new QError('length')
  const [low, high] = toItems(bounds)
  if (isAtom(low) && isAtom(high)) return mapAtoms(x, (a) => withinAtom(a, low, high), 'boolean')
  const lengths = [x, low, high].filter((operand) => !isAtom(operand)).map(count)
  if (lengths.some((length) => length !== lengths[0])) throw new QError('length')
  const itemAt = (operand: QValue, i: number): QValue => (isAtom(operand) ? operand : toItems(operand)[i])
  const answers = Array.from({ length: lengths[0] }, (_, i) => withinAtom(itemAt(x, i), itemAt(low, i), itemAt(high, i)))
  return answers.length === 0 ? emptyVector('boolean') : fromItems(answers)
}

// n sublist y takes up to n items from the front (from the back when n is negative);
// (start;length) sublist y takes a slice. Unlike #, it never repeats items.
function sublist(spec: QValue, y: QValue): QValue {
  if (spec.tag === 'vector' && spec.type === 'long' && spec.items.length === 2) {
    const [start, length] = spec.items as number[]
    return sliceOf(y, start, start + length)
  }
  if (!isAtom(spec) || spec.type !== 'long' || isNullAtom(spec)) throw new QError('type')
  const n = spec.value as number
  return n >= 0 ? sliceOf(y, 0, n) : sliceOf(y, count(y) + n, count(y))
}

export const setOpsBuiltins: BuiltinTable = {
  except: { dyad: (x, y) => filterByMembership(x, y, false) },
  inter: { dyad: (x, y) => filterByMembership(x, y, true) },
  union: { dyad: (x, y) => distinct(concat(x, y)) },
  cross: { dyad: cross },
  within: { dyad: within },
  sublist: { dyad: sublist },
}
