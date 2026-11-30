import {
  atom, bool, fromItems, nullOf, vec,
  type AtomValue, type QAtom, type QType, type QValue,
} from './values'
import { infinityOf, NULL_NS, TYPE_INFO } from './types/info'
import {
  parseDate, parseMinute, parseMonth, parseSecond, parseTime, parseTimespan, parseTimestamp,
} from './temporal/parse'

// Reading number-like literals from source text: 42, 1.5e-3, 1h, 0x0f, 0W, 0Nd, 2024.01.15, 09:30, 0D01:00 ...

// What the scanner found: the value, where it ends, and whether the text spelled out its type.
// "typed" literals (1h, 0x0f, 2024.01.15) name their type; plain ones (1, 2.5, 0N) are just longs or floats.
export interface Scanned {
  value: QValue
  end: number
  typed?: boolean
  suffixed?: boolean // a clock literal that ends in u, v or t (20:00t), which types a whole vector of clocks
}

// Regular expressions with the sticky flag `y` only match exactly at `lastIndex`,
// which lets us test "does a date start right here?" without slicing the string.
const NOT_NAME = '(?![A-Za-z0-9_])' // the literal must not run straight into a letter, digit or underscore
const CLOCK = '\\d{2}(?::\\d{2}(?::\\d{2}(?:\\.\\d*)?)?)?' // hh, hh:mm, hh:mm:ss or hh:mm:ss.fff
const TIMESTAMP_RE = new RegExp(`\\d{4}\\.\\d{2}\\.\\d{2}D(?:${CLOCK})?${NOT_NAME}`, 'y')
const TIMESPAN_RE = new RegExp(`\\d+D(?:${CLOCK})?${NOT_NAME}`, 'y')
const DATE_RE = /\d{4}\.\d{2}\.\d{2}(?![\d.])/y
const MONTH_RE = new RegExp(`\\d{4}\\.\\d{2}m${NOT_NAME}`, 'y')
const CLOCK_RE = /\d{2}:\d{2}(?::\d{2}(?:\.\d*)?)?/y
const CLOCK_SUFFIX_RE = new RegExp(`[uvt]${NOT_NAME}`, 'y') // 20:00t is a time, 20:00v a second, 20:00u a minute
const BYTES_RE = new RegExp(`0x[0-9A-Fa-f]*${NOT_NAME}`, 'y')
const BOOLEAN_RE = new RegExp(`[01]+b${NOT_NAME}`, 'y')
const SPECIAL_RE = new RegExp(`0([NW])([hijepdmnuvt]?)${NOT_NAME}`, 'y') // 0N 0Wh 0Nd ...
const FLOAT_SPECIAL_RE = new RegExp(`0([nw])${NOT_NAME}`, 'y') // 0n 0w
// Digits with an optional fraction (`1.` and `.5` are allowed), an optional exponent (`1e3`, `1.5e-3`)
// and an optional type suffix: f float, h short, i int, j long, e real.
const NUMBER_RE = new RegExp(`(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?(?:[fhije]${NOT_NAME})?`, 'y')

// Run a sticky regex at a position; returns the matched text or undefined.
function execAt(re: RegExp, text: string, index: number): RegExpExecArray | null {
  re.lastIndex = index
  return re.exec(text)
}

export const matchAt = (re: RegExp, text: string, index: number): string | undefined => execAt(re, text, index)?.[0]

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'

// Whether a number literal could start at `i`: a digit or `.5`, either one optionally after a `-`.
export function startsNumber(text: string, i: number): boolean {
  const at = text[i] === '-' ? i + 1 : i
  return isDigit(text[at]) || (text[at] === '.' && isDigit(text[at + 1]))
}

// The type for each letter after 0N / 0W (0Nh is a short null); no letter means long.
const LETTER_TYPES: Record<string, QType> = Object.fromEntries(
  Object.entries(TYPE_INFO).map(([type, info]) => [info.letter, type as QType]),
)

// ---------- one literal ----------

// A temporal atom, or the null of its type when the text was not a real date or time.
export function temporalAtom(type: QType, value: AtomValue): QAtom {
  const isInvalid = typeof value === 'bigint' ? value === NULL_NS : Number.isNaN(value)
  return isInvalid ? nullOf(type) : atom(type, value)
}

// The value of 0N / 0W (with an optional type letter) or 0n / 0w.
function specialAtom(kind: string, letter: string): QAtom {
  const type = letter === '' ? 'long' : LETTER_TYPES[letter]
  if (kind === 'N') return nullOf(type)
  return atom(type, infinityOf(type) as AtomValue)
}

// "0x0f" -> one byte atom; "0x0102" -> a byte vector. An odd number of digits is not a valid byte string.
function bytesValue(text: string): QValue | undefined {
  const digits = text.slice(2)
  if (digits.length % 2 !== 0) return undefined
  const bytes = (digits.match(/../g) ?? []).map((pair) => parseInt(pair, 16)) // each pair of hex digits is one byte
  return bytes.length === 1 ? atom('byte', bytes[0]) : vec('byte', bytes)
}

// The atom for a clock text with a type letter after it: 20:00t is a time, 20:00v a second, 20:00u a minute.
function suffixedClockAtom(clock: string, letter: string): QAtom {
  if (letter === 't') return temporalAtom('time', parseTime(clock))
  return letter === 'v' ? temporalAtom('second', parseSecond(clock)) : temporalAtom('minute', parseMinute(clock))
}

// The atom for a clock text: minute (hh:mm), second (hh:mm:ss), time (up to 3 fraction digits) or timespan (more).
function clockAtom(text: string): QAtom {
  const [, fraction] = text.split('.')
  if (fraction !== undefined && fraction.length > 3) return temporalAtom('timespan', parseTimespan(`0D${text}`))
  if (fraction !== undefined) return temporalAtom('time', parseTime(text))
  return text.length === 5 ? temporalAtom('minute', parseMinute(text)) : temporalAtom('second', parseSecond(text))
}

// Turn the text of a plain or suffixed number into an atom (or undefined when the suffix does not fit the digits).
function numberAtom(text: string): QAtom | undefined {
  const suffix = /[a-z]$/.test(text) ? text.at(-1) : undefined // an exponent always ends in digits, so a final letter is a suffix
  const n = parseFloat(text) // parseFloat stops at the suffix letter
  const hasFraction = /[.e]/.test(suffix ? text.slice(0, -1) : text) // a decimal point or an exponent
  if (suffix === 'e') return atom('real', Math.fround(n))
  if (suffix === 'f' || (!suffix && hasFraction)) return atom('float', n)
  if (hasFraction) return undefined // 1.5h and 1.5i make no sense
  const type = suffix ? LETTER_TYPES[suffix] : 'long'
  return atom(type, fitsType(type, n) ? n : NaN) // a number too big for its type becomes that type's null
}

// Whether a whole number is inside the range of its type (short and int are 2 and 4 bytes; long is a JS number).
export function fitsType(type: QType, n: number): boolean {
  const limit = infinityOf(type) as number
  return type === 'long' || Math.abs(n) <= limit // the limit itself is the type's infinity, e.g. 32767h is 0Wh
}

// Flip the sign of a scalar written after a minus (-5, -0W, -0D01:00). Nulls stay null.
function negated(a: QAtom): QAtom {
  if (typeof a.value === 'bigint') return a.value === NULL_NS ? a : atom(a.type, -a.value)
  return atom(a.type, -(a.value as number))
}

// Scan the literal at `start` (after any minus sign) and say whether it spells out its type.
function scanUnsigned(text: string, start: number, negative: boolean): Scanned | null {
  const found = (value: QValue, length: number, typed: boolean): Scanned => ({ value, end: start + length, typed })
  const scalar = (a: QAtom, length: number, typed = true): Scanned => found(negative ? negated(a) : a, length, typed)

  const timestamp = matchAt(TIMESTAMP_RE, text, start)
  if (timestamp) return scalar(temporalAtom('timestamp', parseTimestamp(timestamp.replace(/D$/, 'D00:00'))), timestamp.length)
  const timespan = matchAt(TIMESPAN_RE, text, start)
  if (timespan) return scalar(temporalAtom('timespan', parseTimespan(timespan)), timespan.length)
  const date = matchAt(DATE_RE, text, start)
  if (date) return scalar(temporalAtom('date', parseDate(date)), date.length)
  const month = matchAt(MONTH_RE, text, start)
  if (month) return scalar(temporalAtom('month', parseMonth(month)), month.length)
  const clock = matchAt(CLOCK_RE, text, start)
  if (clock) {
    const letter = matchAt(CLOCK_SUFFIX_RE, text, start + clock.length)?.[0]
    if (letter === undefined) return scalar(clockAtom(clock), clock.length)
    return { ...scalar(suffixedClockAtom(clock, letter), clock.length + 1), suffixed: true }
  }

  const bytes = matchAt(BYTES_RE, text, start)
  if (bytes) {
    const value = negative ? undefined : bytesValue(bytes) // a byte string has no sign
    return value ? found(value, bytes.length, true) : null
  }
  const bits = matchAt(BOOLEAN_RE, text, start)
  if (bits && !negative) {
    const items = [...bits.slice(0, -1)].map(Number) // drop the trailing b, one 0/1 per digit
    return found(items.length === 1 ? bool(items[0]) : vec('boolean', items), bits.length, true)
  }
  const special = execAt(SPECIAL_RE, text, start)
  if (special) {
    const atomValue = specialAtom(special[1], special[2])
    return scalar(atomValue, special[0].length, special[2] !== '' && special[2] !== 'j')
  }
  const floatSpecial = execAt(FLOAT_SPECIAL_RE, text, start)
  if (floatSpecial) return scalar(floatSpecial[1] === 'n' ? nullOf('float') : atom('float', Infinity), 2, false)

  const number = matchAt(NUMBER_RE, text, start)
  const parsed = number ? numberAtom(number) : undefined
  if (!number || !parsed) return null
  return scalar(parsed, number.length, /[a-z]$/.test(number)) // typed when a suffix letter ends the number
}

// Read one number-like literal starting at `index` (a digit, a . before a digit, or a - before either).
export function scanNumber(text: string, index: number): Scanned | null {
  const negative = text[index] === '-'
  return scanUnsigned(text, negative ? index + 1 : index, negative)
}

// ---------- vectors: 1 2 3, 1 2 3h, 1 0 1b ----------

const isSpace = (c: string | undefined): boolean => c === ' ' || c === '\t' || c === '\n'

// The numeric types that a suffix at the end of a vector can apply to: 1 2 3h, 1 0 1b.
const SUFFIXABLE: QType[] = ['boolean', 'short', 'int', 'long', 'real', 'float']

const typedOf = (s: Scanned): QAtom => s.value as QAtom

// The clock types, with how many seconds one unit of each is worth.
const CLOCK_SECONDS: Partial<Record<QType, number>> = { minute: 60, second: 1, time: 0.001 }
const isClockType = (type: QType): boolean => type in CLOCK_SECONDS

// A clock atom in another clock type (09:30 as a time is 09:30:00.000). A null stays null.
function convertClock(a: QAtom, type: QType): QAtom {
  const seconds = (a.value as number) * (CLOCK_SECONDS[a.type] as number)
  return atom(type, Math.round(seconds / (CLOCK_SECONDS[type] as number)))
}

// Whether the next literal may join the items found so far to form one vector.
function canJoin(items: Scanned[], next: Scanned): boolean {
  const type = typedOf(next).type
  const plainSoFar = items.every((s) => !s.typed)
  if (!next.typed) return plainSoFar // a plain number cannot follow a typed one: 1h 2 is not one vector
  if (next.suffixed) return items.every((s) => isClockType(typedOf(s).type)) // 13:30 20:00t: the t types every clock
  const sameTyped = items.every((s) => s.typed && typedOf(s).type === type)
  const suffixApplies = SUFFIXABLE.includes(type) && items.every((s) => !s.typed || typedOf(s).type === type)
  return sameTyped || suffixApplies // 1h 2h, or 1 2 3h where the h at the end types every item
}

// Give a plain number the type named by a vector's suffix; undefined when it does not fit (2 3b, 1.5 2h).
function convertPlain(a: QAtom, type: QType): QAtom | undefined {
  if (a.type === type) return a
  if (isClockType(a.type) && isClockType(type)) return convertClock(a, type)
  const n = a.value as number
  if (type === 'boolean') return n === 0 || n === 1 ? bool(n) : undefined
  if (type === 'float' || type === 'real') return atom(type, type === 'real' ? Math.fround(n) : n)
  if (a.type === 'float') return undefined // a fraction cannot become a whole-number type
  if (!Number.isFinite(n)) return Number.isNaN(n) ? nullOf(type) : atom(type, Math.sign(n) * (infinityOf(type) as number))
  return fitsType(type, n) ? atom(type, n) : nullOf(type)
}

// Build the vector from the items found: plain numbers (a float anywhere makes all float) or one shared type.
function vectorOf(items: Scanned[]): QValue | null {
  const atoms = items.map(typedOf)
  const typed = atoms.find((_, i) => items[i].suffixed) ?? atoms.find((_, i) => items[i].typed)
  const type: QType = typed ? typed.type : atoms.some((a) => a.type === 'float') ? 'float' : atoms[0].type
  const converted = atoms.map((a) => convertPlain(a, type))
  if (converted.some((a) => a === undefined)) return null
  return fromItems(converted as QAtom[])
}

// Read a number literal, then keep absorbing space-separated numbers of a
// compatible type so `1 2 3` becomes one vector token.
export function scanNumberVector(text: string, index: number): Scanned | null {
  const first = scanNumber(text, index)
  if (!first || first.value.tag !== 'atom') return first

  const items: Scanned[] = [first]
  let end = first.end
  for (;;) {
    let next = end
    while (isSpace(text[next])) next++
    if (next === end || !startsNumber(text, next)) break // need at least one space, then a number
    const scanned = scanNumber(text, next)
    if (!scanned || scanned.value.tag !== 'atom' || !canJoin(items, scanned)) break
    items.push(scanned)
    end = scanned.end
  }
  if (items.length === 1) return first
  const value = vectorOf(items)
  return value ? { value, end } : null
}
