import { QError } from '../errors'
import { isZeroAtom } from '../truth'
import { atom, bool, float, type BuiltinTable, type QAtom, type QType } from '../values'
import { atomwise, fitNumber, isIntegerType, isNumericType, mapAtoms, promote, unaryType, type AtomOp } from './arithmetic'

// The number inside a numeric atom (boolean, byte, short, int, long, real or float); anything else is a type error.
function numberOf(a: QAtom): number {
  if (!isNumericType(a.type)) throw new QError('type')
  return a.value as number
}

// A monadic function that always gives a float, such as sqrt or exp.
const toFloat = (f: (n: number) => number) => (x: Parameters<typeof mapAtoms>[0]) =>
  mapAtoms(x, (a) => float(f(numberOf(a))), 'float')

// A monadic function that gives a long for any numeric input, such as floor or ceiling.
const toLong = (f: (n: number) => number) => (x: Parameters<typeof mapAtoms>[0]) =>
  mapAtoms(x, (a) => atom('long', f(numberOf(a))), 'long') // NaN (null) stays NaN: floor 0n is 0N

// abs keeps the type of its argument, except that booleans (and bytes) give ints.
const absolute = (x: Parameters<typeof mapAtoms>[0]) =>
  mapAtoms(x, (a) => {
    const type = unaryType(a.type)
    return atom(type, fitNumber(type, Math.abs(numberOf(a))))
  })

// x mod y: the remainder, never negative for a positive y (so -7 mod 3 is 2).
// Longs give a long, anything with a float gives a float; a zero divisor gives a null.
const modAtoms: AtomOp = (a, b) => {
  const [x, y] = [numberOf(a), numberOf(b)]
  const type = isIntegerType(a.type) && isIntegerType(b.type) ? promote(a.type, b.type) : 'float'
  return atom(type, y === 0 ? NaN : fitNumber(type, ((x % y) + y) % y))
}

// x div y: integer division rounding down (so -7 div 2 is -4). Like q, the result keeps the type of x,
// except that booleans, bytes, shorts and reals give an int.
const divAtoms: AtomOp = (a, b) => {
  const [x, y] = [numberOf(a), numberOf(b)]
  const type: QType = ['boolean', 'byte', 'short', 'real'].includes(a.type) ? 'int' : a.type
  return atom(type, y === 0 ? NaN : fitNumber(type, Math.floor(x / y)))
}

// x xexp y is x to the power y.
const powerAtoms: AtomOp = (a, b) => float(Math.pow(numberOf(a), numberOf(b)))

// x xlog y is the logarithm of y in base x. Bases 2 and 10 use exact built-ins (log(8)/log(2) can be off by a hair).
const logBaseAtoms: AtomOp = (a, b) => {
  const [base, n] = [numberOf(a), numberOf(b)]
  if (base === 2) return float(Math.log2(n))
  if (base === 10) return float(Math.log10(n))
  return float(Math.log(n) / Math.log(base))
}

export const mathBuiltins: BuiltinTable = {
  abs: { monad: absolute },
  sqrt: { monad: toFloat(Math.sqrt) },
  exp: { monad: toFloat(Math.exp) },
  log: { monad: toFloat(Math.log) },
  reciprocal: { monad: toFloat((n) => 1 / n) },
  floor: { monad: toLong(Math.floor) },
  ceiling: { monad: toLong(Math.ceil) },
  signum: { monad: (x) => mapAtoms(x, (a) => atom('int', Math.sign(numberOf(a))), 'int') }, // q gives an int
  not: { monad: (x) => mapAtoms(x, (a) => bool(isZeroAtom(a)), 'boolean') },
  mod: { dyad: (x, y) => atomwise(x, y, modAtoms) },
  div: { dyad: (x, y) => atomwise(x, y, divAtoms) },
  xexp: { dyad: (x, y) => atomwise(x, y, powerAtoms, 'float') },
  xlog: { dyad: (x, y) => atomwise(x, y, logBaseAtoms, 'float') },
}
