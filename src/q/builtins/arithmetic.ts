import { QError } from '../errors'
import {
  isIntegralType, isNanosecondType, isNumericType, isTemporalType, NUMERIC_RANK,
} from '../types/info'
import {
  atom, count, dict, emptyVector, fromItems, isAtom, isNullAtom, nullOf, toItems,
  type BuiltinTable, type QAtom, type QType, type QValue,
} from '../values'
import { floorDiv } from '../temporal/calendar'
import { negateTemporal, temporalArithmetic, type TemporalOp } from './temporalArithmetic'

// ---------- shared helpers (also used by compare.ts and lists.ts) ----------

export type AtomOp = (a: QAtom, b: QAtom) => QAtom

export { isNumericType, isTemporalType }
export const isIntegerType = isIntegralType

// The element type of a vector, or undefined for anything else.
const vectorType = (v: QValue): QType | undefined => (v.tag === 'vector' ? v.type : undefined)

// A harmless sample atom of a type: 1 for numbers (so that division and the like never fail),
// a letter for a char and a name for a symbol (so that the sample has the right kind of value).
export function sampleAtom(type: QType): QAtom {
  if (type === 'char' || type === 'symbol') return atom(type, 'a')
  return atom(type, typeof nullOf(type).value === 'bigint' ? 1n : 1)
}

// The type an empty result gets: the type `op` gives for one sample pair of the operand types (the add/subtract
// matrices decide it, not the operand's own type). undefined when an operand has no type to sample.
// When the operation rejects the sample pair, the q error propagates: it is the error the non-empty case gives too.
function probeResultType(x: QValue, y: QValue, op: AtomOp): QType | undefined {
  const [xType, yType] = [isAtom(x) ? x.type : vectorType(x), isAtom(y) ? y.type : vectorType(y)]
  if (!xType || !yType) return undefined
  return op(sampleAtom(xType), sampleAtom(yType)).type
}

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
  if (n === 0) return emptyVector(emptyType ?? probeResultType(x, y, op) ?? vectorType(x) ?? vectorType(y) ?? 'long')
  return fromItems(results)
}

// The result of mapping `f` over an empty list: an empty vector of the type f gives for a sample item
// (so neg 0#1b is an empty int vector, like neg 1b), or of `emptyType` when the caller knows it.
function emptyResult(x: QValue, f: (a: QAtom) => QAtom, emptyType?: QType): QValue {
  if (emptyType) return emptyVector(emptyType)
  return x.tag === 'vector' ? emptyVector(f(sampleAtom(x.type)).type) : x
}

// Apply `f` to every atom inside a value, keeping its shape.
export function mapAtoms(x: QValue, f: (a: QAtom) => QAtom, emptyType?: QType): QValue {
  if (isAtom(x)) return f(x)
  if (x.tag === 'dict') return dict(x.keys, mapAtoms(x.values, f, emptyType))
  if (x.tag !== 'vector' && x.tag !== 'list') throw new QError('type')
  if (count(x) === 0) return emptyResult(x, f, emptyType)
  return fromItems(toItems(x).map((item) => mapAtoms(item, f, emptyType)))
}

// ---------- arithmetic on atoms ----------

// The type of the result of arithmetic on two numeric types (the matrices on code.kx.com/q/ref/add/):
// the wider type wins (int < long < real < float), but anything narrower than an int
// (boolean, byte and short, alone or mixed) gives an int, so 1h+1h is 2i.
export function promote(a: QType, b: QType): QType {
  const rank = Math.max(NUMERIC_RANK.indexOf(a), NUMERIC_RANK.indexOf(b))
  return rank <= NUMERIC_RANK.indexOf('short') ? 'int' : NUMERIC_RANK[rank]
}

// The type of neg x and abs x: a short stays a short, a boolean or byte becomes an int, others keep their type.
export const unaryType = (type: QType): QType => (type === 'short' ? 'short' : promote(type, type))

// Force a computed number into the range of its type. Ints and shorts wrap around like the 4 and 2 byte
// integers they stand for (0Wi+1i is the smallest int, which is the null 0Ni); reals lose precision.
export function fitNumber(type: QType, n: number): number {
  if (Number.isNaN(n)) return NaN
  if (type === 'int') {
    const wrapped = n | 0 // `| 0` keeps the low 32 bits as a signed whole number
    return wrapped === -2147483648 ? NaN : wrapped
  }
  if (type === 'short') {
    const wrapped = (n << 16) >> 16 // shift left then right to keep the low 16 bits with their sign
    return wrapped === -32768 ? NaN : wrapped
  }
  return type === 'real' ? Math.fround(n) : n // Math.fround rounds to the nearest 32-bit float
}

// Builds the atom operation for + - *, including the date and time rules in temporalArithmetic.ts.
function arithmetic(symbol: TemporalOp, f: (a: number, b: number) => number): AtomOp {
  return (a, b) => {
    if (isNumericType(a.type) && isNumericType(b.type)) {
      const type = promote(a.type, b.type)
      return atom(type, fitNumber(type, f(a.value as number, b.value as number)))
    }
    const result = temporalArithmetic(symbol, a, b)
    if (!result) throw new QError('type')
    return result
  }
}

export const addAtoms = arithmetic('+', (a, b) => a + b)
export const subtractAtoms = arithmetic('-', (a, b) => a - b)
export const multiplyAtoms = arithmetic('*', (a, b) => a * b)

// % always divides to a float (a real when only reals and whole numbers are involved).
export const divideAtoms: AtomOp = (a, b) => {
  if (!isNumericType(a.type) || !isNumericType(b.type)) throw new QError('type')
  const hasFloat = a.type === 'float' || b.type === 'float'
  const hasReal = a.type === 'real' || b.type === 'real'
  const type = hasReal && !hasFloat ? 'real' : 'float'
  return atom(type, fitNumber(type, (a.value as number) / (b.value as number)))
}

const negateAtom = (a: QAtom): QAtom => {
  if (isTemporalType(a.type)) return negateTemporal(a)
  if (!isNumericType(a.type)) throw new QError('type')
  const type = unaryType(a.type)
  return atom(type, fitNumber(type, -(a.value as number)))
}

// The bar width in nanoseconds for timestamps and timespans: a timespan, or a whole number of nanoseconds.
// undefined for a width that is not a whole number; NaN-like nulls give 0n (no usable width).
function widthInNanoseconds(n: QAtom): bigint | undefined {
  if (n.type === 'timespan') return isNullAtom(n) ? 0n : (n.value as bigint)
  const width = n.value as number
  if (Number.isNaN(width)) return 0n
  return Number.isInteger(width) ? BigInt(width) : undefined
}

// xbar for timestamps and timespans, which count whole nanoseconds. A null, or a width below 1, gives a null.
function xbarNanoseconds(n: QAtom, x: QAtom): QAtom {
  const bar = widthInNanoseconds(n)
  if (bar === undefined) throw new QError('type')
  if (isNullAtom(x) || bar < 1n) return nullOf(x.type)
  return atom(x.type, floorDiv(x.value as bigint, bar) * bar)
}

// n xbar x rounds each x down to a multiple of n; the result keeps x's type.
const xbarAtoms: AtomOp = (n, x) => {
  const xIsNumberOrTime = isNumericType(x.type) || isTemporalType(x.type)
  const widthIsTimespan = n.type === 'timespan' && isNanosecondType(x.type) // a timespan width needs a timespan or timestamp
  if (!(isNumericType(n.type) || widthIsTimespan) || !xIsNumberOrTime) throw new QError('type')
  if (typeof x.value === 'bigint') return xbarNanoseconds(n, x)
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
