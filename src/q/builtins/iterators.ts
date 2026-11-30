import { QError } from '../errors'
import {
  count, dict, fromItems, isFunction, isListLike, list, long, nullOf, toItems,
  type Adverb, type ApplyFn, type QValue,
} from '../values'
import { arity, over, scan } from './adverbs'
import { completeArgs } from './callArgs'
import { tableRow } from './dictTable'

// f each x applies f to every item of x separately. A dictionary keeps its keys; a table is walked row by row.
export function each(fn: QValue, x: QValue, apply: ApplyFn): QValue {
  if (!isFunction(fn)) throw new QError('type')
  if (x.tag === 'atom') return apply(fn, [x])
  if (x.tag === 'dict') return dict(x.keys, each(fn, x.values, apply))
  if (x.tag === 'table') {
    return fromItems(Array.from({ length: count(x) }, (_, row) => apply(fn, [tableRow(x, row)])))
  }
  return fromItems(toItems(x).map((item) => apply(fn, [item])))
}

// f' (each-both): call f on matching items of its list arguments; atom arguments are reused every time.
function eachBoth(fn: QValue, args: QValue[], apply: ApplyFn): QValue {
  if (args.length === 0) throw new QError('rank')
  if (args.length === 1 && args[0].tag === 'dict') {
    return dict(args[0].keys, eachBoth(fn, [args[0].values], apply)) // a dict keeps its keys
  }
  const lists = args.filter(isListLike)
  if (lists.length === 0) return apply(fn, args) // all atoms: just one call
  const length = count(lists[0])
  if (lists.some((l) => count(l) !== length)) throw new QError('length')
  const columns = args.map((a) => (isListLike(a) ? toItems(a) : undefined))
  const results = Array.from({ length }, (_, i) =>
    apply(fn, args.map((a, k) => columns[k]?.[i] ?? a)),
  )
  return fromItems(results)
}

// x f/: y (each-right): call f with the whole of x and each item of y.
function eachRight(fn: QValue, args: QValue[], apply: ApplyFn): QValue {
  if (args.length !== 2) throw new QError('rank')
  const [x, y] = args
  if (!isListLike(y)) return apply(fn, [x, y])
  return fromItems(toItems(y).map((item) => apply(fn, [x, item])))
}

// x f\: y (each-left): call f with each item of x and the whole of y.
function eachLeft(fn: QValue, args: QValue[], apply: ApplyFn): QValue {
  if (args.length !== 2) throw new QError('rank')
  const [x, y] = args
  if (!isListLike(x)) return apply(fn, [x, y])
  return fromItems(toItems(x).map((item) => apply(fn, [item, y])))
}

// What f': uses as the "item before the first" when no seed is given: the identity of + - * and ,
// (so -':1 4 9 starts from 1-0), otherwise a null of the same type as the first item.
function priorOfFirst(fn: QValue, first: QValue): QValue {
  const name = fn.tag === 'builtin' ? fn.name : ''
  if (name === '+' || name === '-') return long(0)
  if (name === '*') return long(1)
  if (name === ',') return list([])
  return first.tag === 'atom' ? nullOf(first.type) : list([])
}

// f': (each-prior): call f with each item and the item before it; x f': y starts from the seed x.
function eachPrior(fn: QValue, args: QValue[], apply: ApplyFn): QValue {
  if (args.length < 1 || args.length > 2) throw new QError('rank')
  if (args.length === 1 && arity(fn) === 1) return each(fn, args[0], apply) // a unary f': is each parallel
  const target = args[args.length - 1]
  if (target.tag === 'dict') return dict(target.keys, eachPrior(fn, [...args.slice(0, -1), target.values], apply))
  const items = toItems(target)
  if (items.length === 0) return target // nothing to compare: the empty list comes back as it is
  const seed = args.length === 2 ? args[0] : priorOfFirst(fn, items[0])
  return fromItems(items.map((item, i) => apply(fn, [item, i === 0 ? seed : items[i - 1]])))
}

// Call the function that an adverb derives from `fn` with the given arguments.
export function callDerived(adverb: Adverb, fn: QValue, args: (QValue | undefined)[], apply: ApplyFn): QValue {
  if (adverb === '/') return over(fn, args, apply)
  if (adverb === '\\') return scan(fn, args, apply)
  const given = completeArgs(fn, args)
  switch (adverb) {
    case "'":
      return eachBoth(fn, given, apply)
    case '/:':
      return eachRight(fn, given, apply)
    case '\\:':
      return eachLeft(fn, given, apply)
    case "':":
      return eachPrior(fn, given, apply)
  }
}
