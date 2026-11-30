import { QError } from '../errors'
import {
  civilFromDays, daysFromCivil, floorDiv, monthsFromYearMonth, NS_PER_DAY, NS_PER_HOUR, NS_PER_MINUTE, NS_PER_MS,
  NS_PER_SECOND, yearMonthFromMonths,
} from '../temporal/calendar'
import { infinityOf, infinitySign, isNanosecondType, isNumericType, isTemporalType, NULL_NS, TYPE_INFO } from '../types/info'
import {
  atom, bool, fromItems, int, isAtom, isListLike, isNullAtom, nullOf, toItems, type BuiltinTable, type QAtom, type QType, type QValue,
} from '../values'
import { fitNumber, mapAtoms } from './arithmetic'
import { tok, typeOfLetter } from './tok'

// Cast: `int$1.5, "i"$1.5 and 6h$1.5 all give 2i. The left side names the type (see https://code.kx.com/q/ref/cast/).

// ---------- numbers ----------

// Round a number into `type`: whole-number types round to the nearest whole number, then wrap around
// (or become null when infinite), as the machine integers they stand for would.
function intoNumeric(type: QType, n: number): number {
  if (type === 'float') return n
  if (type === 'real') return Math.fround(n)
  if (Number.isNaN(n)) return NaN
  const whole = Math.round(n) // rounds halves up: 2.5 -> 3
  if (type === 'long') return whole // a long infinity stays an infinity
  if (!Number.isFinite(whole)) return NaN
  if (type === 'byte') return ((whole % 256) + 256) % 256 // keep the low 8 bits
  return fitNumber(type, whole)
}

// The number inside any atom, for converting it to another numeric type. A null BigInt becomes NaN.
function numberOf(a: QAtom): number {
  if (a.type === 'char') return (a.value as string).charCodeAt(0)
  if (typeof a.value === 'bigint') return isNullAtom(a) ? NaN : Number(a.value)
  return a.value as number
}

function toChar(a: QAtom): QAtom {
  if (a.type === 'char') return a
  const n = numberOf(a)
  return atom('char', Number.isInteger(n) && n >= 0 && n < 256 ? String.fromCharCode(n) : ' ')
}

function toNumeric(target: QType, a: QAtom): QAtom {
  if (a.type === 'symbol') throw new QError('type')
  const n = numberOf(a)
  return target === 'boolean' ? bool(n !== 0) : atom(target, intoNumeric(target, n))
}

// ---------- dates and times ----------

// A time of day as nanoseconds, for any type that holds one (a timestamp gives its time of day).
function dayNanos(a: QAtom): bigint {
  switch (a.type) {
    case 'time':
      return BigInt(a.value as number) * NS_PER_MS
    case 'second':
      return BigInt(a.value as number) * NS_PER_SECOND
    case 'minute':
      return BigInt(a.value as number) * NS_PER_MINUTE
    case 'timespan':
      return a.value as bigint
    case 'timestamp':
      return (a.value as bigint) - floorDiv(a.value as bigint, NS_PER_DAY) * NS_PER_DAY
    default:
      throw new QError('type') // dates and months have no time of day
  }
}

// A day count for a date, a timestamp, or the first day of a month.
function dayNumber(a: QAtom): number {
  if (a.type === 'date') return a.value as number
  if (a.type === 'timestamp') return Number(floorDiv(a.value as bigint, NS_PER_DAY))
  if (a.type === 'month') {
    const { year, month } = yearMonthFromMonths(a.value as number)
    return daysFromCivil({ year, month, day: 1 })
  }
  throw new QError('type')
}

function monthNumber(a: QAtom): number {
  if (a.type === 'month') return a.value as number
  const { year, month } = civilFromDays(dayNumber(a))
  return monthsFromYearMonth(year, month)
}

function toTemporal(target: QType, a: QAtom): QAtom {
  if (a.type === 'symbol' || a.type === 'char') throw new QError('type')
  if (isNullAtom(a)) return nullOf(target)
  if (isNumericType(a.type)) {
    // A plain number counts in the target's own unit: 5 as a date is 5 days, as a timestamp 5 nanoseconds.
    const n = intoNumeric('long', numberOf(a))
    if (!isNanosecondType(target)) return atom(target, n)
    return atom(target, Number.isFinite(n) ? BigInt(n) : NULL_NS)
  }
  switch (target) {
    case 'date':
      return atom('date', dayNumber(a))
    case 'month':
      return atom('month', monthNumber(a))
    case 'timestamp':
      if (a.type === 'date' || a.type === 'month') return atom('timestamp', BigInt(dayNumber(a)) * NS_PER_DAY)
      throw new QError('type')
    case 'timespan':
      return atom('timespan', dayNanos(a))
    case 'minute':
      return atom('minute', Number(dayNanos(a) / NS_PER_MINUTE))
    case 'second':
      return atom('second', Number(dayNanos(a) / NS_PER_SECOND))
    default:
      return atom('time', Number(dayNanos(a) / NS_PER_MS))
  }
}

// ---------- the cast itself ----------

// The infinity of the target type with the sign of the source's infinity, or undefined when the source is not
// an infinity or the target has none. Per https://code.kx.com/q/ref/cast/ infinities stay infinities.
function castInfinity(target: QType, a: QAtom): QAtom | undefined {
  const sign = infinitySign(a.type, a.value)
  const infinity = infinityOf(target)
  if (sign === 0 || infinity === undefined) return undefined
  return atom(target, sign === 1 ? infinity : -infinity) // unary minus works on a number and on a BigInt
}

export function castAtom(target: QType, a: QAtom): QAtom {
  if (a.type === target) return a
  const infinity = castInfinity(target, a)
  if (infinity) return infinity
  if (target === 'char') return toChar(a)
  return isTemporalType(target) ? toTemporal(target, a) : toNumeric(target, a)
}

// Cast a value; every atom inside it is converted (cast is atomic).
function castTo(target: QType, y: QValue): QValue {
  if (target === 'symbol') return tok('symbol', y)
  if (y.tag === 'table' || y.tag === 'keyed') throw new QError('type')
  return mapAtoms(y, (a) => castAtom(target, a), target)
}

// `year`mm`dd`hh`uu`ss$x pulls one part out of a date or time.
const PARTS: Record<string, (a: QAtom) => number> = {
  year: (a) => civilFromDays(dayNumber(a)).year,
  mm: (a) => civilFromDays(dayNumber(a)).month,
  dd: (a) => civilFromDays(dayNumber(a)).day,
  hh: (a) => Number((dayNanos(a) / NS_PER_HOUR) % 24n),
  uu: (a) => Number((dayNanos(a) / NS_PER_MINUTE) % 60n),
  ss: (a) => Number((dayNanos(a) / NS_PER_SECOND) % 60n),
}

// A part of a null temporal value is a null int.
const extractPart = (part: string, y: QValue): QValue =>
  mapAtoms(y, (a) => (isNullAtom(a) ? nullOf('int') : int(PARTS[part](a))), 'int')

// The type named by a symbol such as `int (undefined for an unknown name).
const typeNamed = (name: string): QType | undefined => (Object.hasOwn(TYPE_INFO, name) ? (name as QType) : undefined)

// A list of types on the left casts y once per type; a list y on the right is paired with them item by item
// ("BXH"$("42";"42";"42") reads each string with its own letter), and an atom y is used for every type.
function dollarEach(types: QValue, y: QValue): QValue {
  const typeItems = toItems(types)
  const sources = isListLike(y) ? toItems(y) : typeItems.map(() => y)
  if (sources.length !== typeItems.length) throw new QError('length')
  return fromItems(typeItems.map((type, i) => dollar(type, sources[i])))
}

// x$y: the left side picks cast, tok or extraction.
function dollar(x: QValue, y: QValue): QValue {
  if (isListLike(x)) return dollarEach(x, y)
  if (!isAtom(x)) throw new QError('type')
  if (x.type === 'symbol') return dollarSymbol(x.value as string, y)
  if (x.type === 'char') return dollarChar(x.value as string, y)
  if (x.type === 'short') return dollarCode(x.value as number, y)
  throw new QError('type')
}

// `week$x gives the Monday on or before each date or timestamp, as a date (a month has no week).
function weekStart(a: QAtom): QAtom {
  if (a.type !== 'date' && a.type !== 'timestamp') throw new QError('type')
  if (isNullAtom(a)) return nullOf('date')
  const day = dayNumber(a) // days since 2000.01.01, which was a Saturday, so day 2 was the first Monday
  const daysSinceMonday = (((day - 2) % 7) + 7) % 7 // the extra + 7 keeps the remainder positive before 2000
  return atom('date', day - daysSinceMonday)
}

export function dollarSymbol(name: string, y: QValue): QValue {
  if (name === '') return tok('symbol', y) // `$"abc": the null symbol turns a string into a symbol
  if (name === 'week') return mapAtoms(y, weekStart, 'date')
  if (Object.hasOwn(PARTS, name)) return extractPart(name, y)
  const target = typeNamed(name)
  if (!target) throw new QError('type')
  return castTo(target, y)
}

// "i"$y casts, "I"$y reads a string, "*"$y leaves y alone.
function dollarChar(letter: string, y: QValue): QValue {
  if (letter === '*') return y
  const target = typeOfLetter(letter)
  if (!target) throw new QError('type')
  return letter === letter.toLowerCase() ? castTo(target, y) : tok(target, y)
}

// 6h$y casts to type number 6, -6h$y reads a string as that type, 0h$y leaves y alone.
function dollarCode(code: number, y: QValue): QValue {
  if (code === 0) return y
  const target = (Object.keys(TYPE_INFO) as QType[]).find((type) => TYPE_INFO[type].code === Math.abs(code))
  if (!target) throw new QError('type')
  return code > 0 ? castTo(target, y) : tok(target, y)
}

export const castBuiltins: BuiltinTable = {
  $: { dyad: dollar },
}
