import { QError } from '../errors'
import { checkLength } from '../limits'
import { isTruthy } from '../truth'
import { fromItems, isFunction, long, toItems, type ApplyFn, type QValue } from '../values'
import { completeArgs } from './callArgs'
import { matches } from './compare'
import { baseBuiltins } from './registry'

// How many arguments a function takes. Functions taking two are folded by / and \;
// functions taking one are iterated (converge, do, while).
export function arity(fn: QValue): number {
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

// What `+/` of an empty list gives: the identity of the operator (also the start value of `bar+:1` when bar is undefined).
export function identityOf(fn: QValue): QValue {
  if (fn.tag === 'builtin' && (fn.name === '+' || fn.name === '-')) return long(0)
  if (fn.tag === 'builtin' && fn.name === '*') return long(1)
  return fromItems([])
}

// ---------- fold: f/ and f\ with a two-argument f ----------

interface FoldInputs {
  seed: QValue | undefined // the starting value for the seeded form f/[seed;list]
  items: QValue[] // what to fold over
}

// Split the arguments of a fold into a seed and the items.
function foldInputs(args: QValue[]): FoldInputs {
  return args.length === 2 ? { seed: args[0], items: toItems(args[1]) } : { seed: undefined, items: toItems(args[0]) }
}

// f/ folds the items into one value, left to right: +/1 2 3 is 6. Seeded: f/[10;1 2 3].
function fold(fn: QValue, args: QValue[], apply: ApplyFn): QValue {
  const { seed, items } = foldInputs(args)
  if (seed === undefined && items.length === 0) return identityOf(fn)
  const start = seed ?? items[0] // unseeded: the first item starts the fold
  const rest = seed === undefined ? items.slice(1) : items
  return rest.reduce((acc, item) => apply(fn, [acc, item]), start)
}

// f\ is like fold but keeps every intermediate result: +\1 2 3 is 1 3 6.
function foldKeepingSteps(fn: QValue, args: QValue[], apply: ApplyFn): QValue {
  const { seed, items } = foldInputs(args)
  const results: QValue[] = []
  let acc = seed
  for (const item of items) {
    acc = acc === undefined ? item : apply(fn, [acc, item])
    results.push(acc)
  }
  return fromItems(results)
}

// ---------- iteration: f/ and f\ with a one-argument f ----------

// A runaway guard: q would loop forever on {x+1}/5, the playground stops with 'limit instead.
const MAX_ITERATIONS = 100_000
const RELATIVE_TOLERANCE = 1e-14 // q compares floats "within tolerance" when converging

// Whether two results are the same for converging; floats may differ by a tiny relative amount.
function sameResult(a: QValue, b: QValue): boolean {
  if (a.tag === 'atom' && b.tag === 'atom' && a.type === 'float' && b.type === 'float') {
    const [x, y] = [a.value as number, b.value as number]
    return x === y || (Number.isNaN(x) && Number.isNaN(y)) || Math.abs(x - y) <= RELATIVE_TOLERANCE * Math.max(Math.abs(x), Math.abs(y))
  }
  return matches(a, b)
}

// f/x applies f again and again until a result matches the previous one or the starting value.
// Returns every distinct result starting with x; the repeated result is not added.
function convergeSteps(fn: QValue, x: QValue, apply: ApplyFn): QValue[] {
  const steps = [x]
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const next = apply(fn, [steps[steps.length - 1]])
    if (sameResult(next, steps[steps.length - 1]) || sameResult(next, x)) return steps
    steps.push(next)
  }
  throw new QError('limit')
}

// n f/x applies f n times; test f/x applies f while test says true. Both keep x as the first step.
function repeatSteps(fn: QValue, control: QValue, x: QValue, apply: ApplyFn): QValue[] {
  const steps = [x]
  if (isFunction(control)) {
    for (let i = 0; isTruthy(apply(control, [steps[steps.length - 1]])); i++) {
      if (i >= MAX_ITERATIONS) throw new QError('limit')
      steps.push(apply(fn, [steps[steps.length - 1]]))
    }
    return steps
  }
  if (control.tag !== 'atom' || control.type !== 'long') throw new QError('type')
  const times = control.value as number
  if (Number.isNaN(times) || times < 0) throw new QError('domain')
  checkLength(times + 1) // every step is kept in the result
  for (let i = 0; i < times; i++) steps.push(apply(fn, [steps[steps.length - 1]]))
  return steps
}

// The steps of a one-argument iteration: converge with one argument, do/while with two.
function iterationSteps(fn: QValue, args: QValue[], apply: ApplyFn): QValue[] {
  return args.length === 1 ? convergeSteps(fn, args[0], apply) : repeatSteps(fn, args[0], args[1], apply)
}

// ---------- the two adverbs ----------

// f/ : fold for two-argument functions, iterate (returning the last step) for one-argument ones.
// f/[seed;y;z] for a function of three or more arguments: the running value is passed first,
// then the items of each list at the same position. Returns the last value and every step.
function foldMany(fn: QValue, args: QValue[], apply: ApplyFn): { last: QValue; steps: QValue[] } {
  if (args.length !== arity(fn)) throw new QError('rank')
  const [seed, ...lists] = args
  const columns = lists.map(toItems)
  const length = columns[0].length
  if (columns.some((column) => column.length !== length)) throw new QError('length')
  const steps: QValue[] = []
  let running = seed
  for (let i = 0; i < length; i++) {
    running = apply(fn, [running, ...columns.map((column) => column[i])])
    steps.push(running)
  }
  return { last: running, steps }
}

// f/ : fold for functions of two or more arguments, iterate (returning the last step) for one-argument ones.
export function over(fn: QValue, args: (QValue | undefined)[], apply: ApplyFn): QValue {
  const given = completeArgs(fn, args)
  if (arity(fn) > 2) return foldMany(fn, given, apply).last
  if (given.length > 2) throw new QError('rank')
  if (arity(fn) === 2) return fold(fn, given, apply)
  return iterationSteps(fn, given, apply).at(-1) as QValue // there is always at least the starting value
}

// f : like over but keeps every step.
export function scan(fn: QValue, args: (QValue | undefined)[], apply: ApplyFn): QValue {
  const given = completeArgs(fn, args)
  if (arity(fn) > 2) return fromItems(foldMany(fn, given, apply).steps)
  if (given.length > 2) throw new QError('rank')
  if (arity(fn) === 2) return foldKeepingSteps(fn, given, apply)
  return fromItems(iterationSteps(fn, given, apply))
}
