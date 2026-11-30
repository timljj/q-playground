import type { AtomValue, QType } from '../values'

// How the value of each type is stored in JavaScript:
//   'number' - a JS number (NaN is the null),
//   'bigint' - a BigInt count of nanoseconds (a very large whole number type, see below),
//   'text'   - a string (char and symbol).
export type Storage = 'number' | 'bigint' | 'text'

export interface TypeInfo {
  code: number // q's type number: -code for an atom, +code for a vector (type 1h is -5)
  letter: string // the character used in casts ("i"$x), tok ("I"$s) and null/infinity literals (0Ni)
  storage: Storage
}

// One row per type. The codes come from https://code.kx.com/q/basics/datatypes/
export const TYPE_INFO: Record<QType, TypeInfo> = {
  boolean: { code: 1, letter: 'b', storage: 'number' },
  byte: { code: 4, letter: 'x', storage: 'number' },
  short: { code: 5, letter: 'h', storage: 'number' },
  int: { code: 6, letter: 'i', storage: 'number' },
  long: { code: 7, letter: 'j', storage: 'number' },
  real: { code: 8, letter: 'e', storage: 'number' },
  float: { code: 9, letter: 'f', storage: 'number' },
  char: { code: 10, letter: 'c', storage: 'text' },
  symbol: { code: 11, letter: 's', storage: 'text' },
  timestamp: { code: 12, letter: 'p', storage: 'bigint' },
  month: { code: 13, letter: 'm', storage: 'number' },
  date: { code: 14, letter: 'd', storage: 'number' },
  timespan: { code: 16, letter: 'n', storage: 'bigint' },
  minute: { code: 17, letter: 'u', storage: 'number' },
  second: { code: 18, letter: 'v', storage: 'number' },
  time: { code: 19, letter: 't', storage: 'number' },
}

// The numeric types from "narrowest" to "widest": the rank decides the type of an arithmetic result.
export const NUMERIC_RANK: QType[] = ['boolean', 'byte', 'short', 'int', 'long', 'real', 'float']
export const INTEGRAL_TYPES: QType[] = ['boolean', 'byte', 'short', 'int', 'long']
export const TEMPORAL_TYPES: QType[] = ['timestamp', 'month', 'date', 'timespan', 'minute', 'second', 'time']

export const isNumericType = (t: QType): boolean => NUMERIC_RANK.includes(t)
export const isIntegralType = (t: QType): boolean => INTEGRAL_TYPES.includes(t)
export const isTemporalType = (t: QType): boolean => TEMPORAL_TYPES.includes(t)
export const isNanosecondType = (t: QType): boolean => TYPE_INFO[t].storage === 'bigint'

// ---------- nulls and infinities ----------

// A BigInt literal is a number followed by n, so 5n is the BigInt 5. BigInts are whole numbers of any size;
// q's own timestamps are 64-bit integers, so we use the same two special values q does:
// the smallest 64-bit number is the null and the largest is the infinity.
export const NULL_NS = -(2n ** 63n)
export const INFINITY_NS = 2n ** 63n - 1n

// The largest values of the 4-byte and 2-byte integers; they double as q's "infinity" for those types.
export const INT_INFINITY = 2147483647
export const SHORT_INFINITY = 32767

// The (positive) infinity of a type as stored: floats and longs use JavaScript's Infinity (longs are JS numbers
// here, not 64-bit integers); int-like types use their largest value; nanosecond types use INFINITY_NS.
export function infinityOf(type: QType): AtomValue | undefined {
  switch (type) {
    case 'long':
    case 'real':
    case 'float':
      return Infinity
    case 'short':
      return SHORT_INFINITY
    case 'int':
    case 'month':
    case 'date':
    case 'minute':
    case 'second':
    case 'time':
      return INT_INFINITY
    case 'timestamp':
    case 'timespan':
      return INFINITY_NS
    default:
      return undefined // boolean, byte, char and symbol have no infinity
  }
}

// The null of a type as stored (numbers use NaN; symbol and char have their own nulls).
export function nullValueOf(type: QType): AtomValue {
  if (type === 'symbol') return ''
  if (type === 'char') return ' '
  if (type === 'boolean' || type === 'byte') return 0 // these types have no null; 0 is the nearest thing
  return TYPE_INFO[type].storage === 'bigint' ? NULL_NS : NaN
}

// +1 when the value is the type's infinity, -1 when it is minus infinity, otherwise 0.
export function infinitySign(type: QType, value: AtomValue): -1 | 0 | 1 {
  const infinity = infinityOf(type)
  if (infinity === undefined) return 0
  if (value === infinity) return 1
  if (typeof value === 'bigint') return value === -INFINITY_NS ? -1 : 0
  return value === -(infinity as number) ? -1 : 0
}

export function isNullValue(type: QType, value: AtomValue): boolean {
  if (type === 'symbol') return value === ''
  if (type === 'char') return value === ' '
  if (type === 'boolean' || type === 'byte') return false
  return typeof value === 'bigint' ? value === NULL_NS : Number.isNaN(value)
}
