import { QError } from '../errors'
import { fromItems, isFunction, long, toItems, type ApplyFn, type QValue } from '../values'
import { baseBuiltins } from './registry'

// How many arguments a function takes. Only functions taking two can be folded by / and \.
function arity(fn: QValue): number {
  switch (fn.tag) {
    case 'lambda':
      return fn.params.length
    case 'projection':
      return fn.args.filter((a) => a === undefined).length // holes still to fill
    case 'builtin': {
      const known = Object.hasOwn(baseBuiltins, fn.name) // `each` lives outside the table
      return known && !baseBuiltins[fn.name].dyad ? 1 : 2
    }
    default:
      return 2
  }
}

// What `+/` of an empty list gives: the identity of the operator.
function identityOf(fn: QValue): QValue {
  if (fn.tag === 'builtin' && fn.name === '+') return long(0)
  if (fn.tag === 'builtin' && fn.name === '*') return long(1)
  return fromItems([])
}

interface FoldInputs {
  seed: QValue | undefined // the starting value for the seeded form f/[seed;list]
  items: QValue[] // what to fold over
}

// Shared by over and scan: validate the call and split it into a seed and the items.
function foldInputs(fn: QValue, args: (QValue | undefined)[]): FoldInputs {
  if (args.length < 1 || args.length > 2) throw new QError('rank')
  if (!isFunction(fn)) throw new QError('type')
  if (arity(fn) < 2) throw new QError('nyi') // f/ with a one-argument f means "converge": unsupported
  const [first, second] = args
  if (first === undefined || (args.length === 2 && second === undefined)) throw new QError('nyi')
  return args.length === 2 ? { seed: first, items: toItems(second!) } : { seed: undefined, items: toItems(first) }
}

// f/ folds the items into one value, left to right: +/1 2 3 is 6. Seeded: f/[10;1 2 3].
export function over(fn: QValue, args: (QValue | undefined)[], apply: ApplyFn): QValue {
  const { seed, items } = foldInputs(fn, args)
  if (seed === undefined && items.length === 0) return identityOf(fn)
  const start = seed ?? items[0] // unseeded: the first item starts the fold
  const rest = seed === undefined ? items.slice(1) : items
  return rest.reduce((acc, item) => apply(fn, [acc, item]), start)
}

// f\ is like over but keeps every intermediate result: +\1 2 3 is 1 3 6.
export function scan(fn: QValue, args: (QValue | undefined)[], apply: ApplyFn): QValue {
  const { seed, items } = foldInputs(fn, args)
  if (seed === undefined && items.length === 0) return identityOf(fn)
  const results: QValue[] = []
  let acc = seed
  for (const item of items) {
    acc = acc === undefined ? item : apply(fn, [acc, item])
    results.push(acc)
  }
  return fromItems(results)
}

// f each x applies f to every item of x separately.
export function each(fn: QValue, x: QValue, apply: ApplyFn): QValue {
  if (!isFunction(fn)) throw new QError('type')
  if (x.tag === 'atom') return apply(fn, [x])
  return fromItems(toItems(x).map((item) => apply(fn, [item])))
}
