import { QError } from '../errors'
import {
  atom, count, dict, emptyVector, fromItems, isAtom, toItems,
  type BuiltinTable, type QAtom, type QType, type QValue,
} from '../values'

// ---------- shared helpers (also used by compare.ts and lists.ts) ----------

export type AtomOp = (a: QAtom, b: QAtom) => QAtom

const NUMERIC_TYPES: QType[] = ['boolean', 'long', 'float']
const TEMPORAL_TYPES: QType[] = ['date', 'time', 'timestamp']
export const isNumericType = (t: QType): boolean => NUMERIC_TYPES.includes(t)
export const isTemporalType = (t: QType): boolean => TEMPORAL_TYPES.includes(t)
const isIntegerType = (t: QType): boolean => t === 'boolean' || t === 'long'

// The element type of a vector, or undefined for anything else.
const vectorType = (v: QValue): QType | undefined => (v.tag === 'vector' ? v.type : undefined)

// Apply `op` to every pair of atoms, extending atoms over vectors (q's "atomic" behaviour).
// `emptyType` is the type of the result when the inputs are empty vectors.
export function atomwise(x: QValue, y: QValue, op: AtomOp, emptyType?: QType): QValue {
  if (isAtom(x) && isAtom(y)) return op(x, y)
  if (x.tag === 'dict' && y.tag === 'dict') throw new QError('nyi')
  if (x.tag === 'dict') return dict(x.keys, atomwise(x.values, y, op, emptyType))
  if (y.tag === 'dict') return dict(y.keys, atomwise(x, y.values, op, emptyType))
  const listLike = (v: QValue): boolean => v.tag === 'atom' || v.tag === 'vector' || v.tag === 'list'
  if (!listLike(x) || !listLike(y)) throw new QError('type') // tables and functions are not arithmetic operands
  if (!isAtom(x) && !isAtom(y) && count(x) !== count(y)) throw new QError('length')

  const xs = toItems(x)
  const ys = toItems(y)
  const n = isAtom(x) ? ys.length : xs.length
  const results = Array.from({ length: n }, (_, i) =>
    atomwise(isAtom(x) ? x : xs[i], isAtom(y) ? y : ys[i], op, emptyType),
  )
  if (n === 0) return emptyVector(emptyType ?? vectorType(x) ?? vectorType(y) ?? 'long')
  return fromItems(results)
}

// Apply `f` to every atom inside a value, keeping its shape.
export function mapAtoms(x: QValue, f: (a: QAtom) => QAtom, emptyType?: QType): QValue {
  if (isAtom(x)) return f(x)
  if (x.tag === 'dict') return dict(x.keys, mapAtoms(x.values, f, emptyType))
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('type')
  if (count(x) === 0) return emptyType ? emptyVector(emptyType) : x
  return fromItems(toItems(x).map((item) => mapAtoms(item, f, emptyType)))
}

// ---------- arithmetic on atoms ----------

// boolean < long < float; two booleans still give a long (as in q).
function promote(a: QType, b: QType): QType {
  const rank = Math.max(NUMERIC_TYPES.indexOf(a), NUMERIC_TYPES.indexOf(b), 1)
  return NUMERIC_TYPES[rank]
}

// Builds the atom operation for + - *, including the date rules:
// date+long -> date, long+date -> date, date-long -> date, date-date -> long.
function arithmetic(symbol: '+' | '-' | '*', f: (a: number, b: number) => number): AtomOp {
  return (a, b) => {
    const [x, y] = [a.value as number, b.value as number] // safe: strings are rejected below
    if (isNumericType(a.type) && isNumericType(b.type)) return atom(promote(a.type, b.type), f(x, y))
    if (symbol !== '*') {
      if (isTemporalType(a.type) && isIntegerType(b.type)) return atom(a.type, f(x, y))
      if (symbol === '+' && isIntegerType(a.type) && isTemporalType(b.type)) return atom(b.type, f(x, y))
      if (symbol === '-' && a.type === b.type && isTemporalType(a.type)) return atom('long', f(x, y))
    }
    throw new QError('type')
  }
}

const addAtoms = arithmetic('+', (a, b) => a + b)
const subtractAtoms = arithmetic('-', (a, b) => a - b)
const multiplyAtoms = arithmetic('*', (a, b) => a * b)

// % always divides to a float.
const divideAtoms: AtomOp = (a, b) => {
  if (!isNumericType(a.type) || !isNumericType(b.type)) throw new QError('type')
  return atom('float', (a.value as number) / (b.value as number))
}

const negateAtom = (a: QAtom): QAtom => {
  if (!isNumericType(a.type)) throw new QError('type')
  return atom(promote(a.type, 'long'), -(a.value as number))
}

// n xbar x rounds each x down to a multiple of n; the result keeps x's type.
const xbarAtoms: AtomOp = (n, x) => {
  const xIsNumberOrTime = isNumericType(x.type) || isTemporalType(x.type)
  if (!isNumericType(n.type) || !xIsNumberOrTime) throw new QError('type')
  const width = n.value as number
  const type = isTemporalType(x.type) ? x.type : promote(n.type, x.type)
  return atom(type, width === 0 ? NaN : Math.floor((x.value as number) / width) * width)
}

export const arithmeticBuiltins: BuiltinTable = {
  '+': { dyad: (x, y) => atomwise(x, y, addAtoms) },
  '-': {
    monad: (x) => mapAtoms(x, negateAtom),
    dyad: (x, y) => atomwise(x, y, subtractAtoms),
  },
  '*': { dyad: (x, y) => atomwise(x, y, multiplyAtoms) },
  '%': { dyad: (x, y) => atomwise(x, y, divideAtoms, 'float') },
  neg: { monad: (x) => mapAtoms(x, negateAtom) },
  xbar: { dyad: (n, x) => atomwise(n, x, xbarAtoms) },
}
