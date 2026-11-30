import { QError } from '../errors'
import { isFunction, toItems, type ApplyFn, type BuiltinTable, type QValue } from '../values'
import { amendWithFunction } from './amend'
import { indexInto } from './dictTable'

// x@y: call x with y when x is a function, otherwise index x at y.
function at(x: QValue, y: QValue, apply: ApplyFn): QValue {
  return isFunction(x) ? apply(x, [y]) : indexInto(x, [y])
}

// x . y: call x with the items of y as its arguments, or index x along the path y.
function dot(x: QValue, y: QValue, apply: ApplyFn): QValue {
  const items = toItems(y)
  if (isFunction(x)) return apply(x, items)
  return items.length === 0 ? x : indexInto(x, items)
}

// @[x;i;f] and @[x;i;f;y] (and .[x;path;f] ...): replace x at i by f applied to the old value
// (to the old value and y when there are four arguments).
function amendWith(args: QValue[], pathOf: (index: QValue) => QValue[], apply: ApplyFn): QValue {
  const [x, index, f, y] = args
  if (args.length > 4) throw new QError('rank')
  if (!isFunction(f)) throw new QError('type')
  return amendWithFunction(x, pathOf(index), f, y, apply)
}

export const applyBuiltins: BuiltinTable = {
  ':': { dyad: (_old, y) => y }, // Assign as a function: @[x;i;:;y] replaces the items by y
  '@': { dyad: at, variadic: (args, apply) => amendWith(args, (index) => [index], apply) },
  '.': { dyad: dot, variadic: (args, apply) => amendWith(args, toItems, apply) },
}
