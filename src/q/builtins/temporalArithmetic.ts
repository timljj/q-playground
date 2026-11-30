import { infinitySign, isIntegralType, isNanosecondType, isTemporalType, INFINITY_NS, NULL_NS } from '../types/info'
import { NS_PER_DAY, NS_PER_MINUTE, NS_PER_MS, NS_PER_SECOND } from '../temporal/calendar'
import { atom, isNullAtom, type QAtom } from '../values'

// Arithmetic that involves dates and times, following https://code.kx.com/q/ref/add/ .
// Timestamps and timespans hold BigInt nanoseconds; every other temporal type holds a plain number
// (days, months, minutes, seconds or milliseconds), so the two kinds are computed separately below.

export type TemporalOp = '+' | '-' | '*'

// Any temporal atom as a count of nanoseconds (NULL_NS when it is null), so different types can be mixed.
function nanos(a: QAtom): bigint {
  if (isNullAtom(a)) return NULL_NS
  const sign = infinitySign(a.type, a.value)
  if (sign !== 0) return BigInt(sign) * INFINITY_NS // an infinity of any temporal type is the nanosecond infinity
  if (a.type === 'date') return BigInt(a.value as number) * NS_PER_DAY // BigInt(n) turns a number into a BigInt
  if (a.type === 'time') return BigInt(a.value as number) * NS_PER_MS
  if (a.type === 'second') return BigInt(a.value as number) * NS_PER_SECOND
  if (a.type === 'minute') return BigInt(a.value as number) * NS_PER_MINUTE
  return a.value as bigint
}

// A rule combines two atoms of known types into one result atom.
type Rule = (x: QAtom, y: QAtom) => QAtom

// A result in nanoseconds: null in means null out.
const inNanos = (type: 'timestamp' | 'timespan', f: (p: bigint, q: bigint) => bigint): Rule => (x, y) => {
  const [p, q] = [nanos(x), nanos(y)]
  if (p === NULL_NS || q === NULL_NS) return atom(type, NULL_NS)
  const infinite = [p, q].find((n) => n === INFINITY_NS || n === -INFINITY_NS)
  return atom(type, infinite ?? f(p, q)) // arithmetic with an infinity stays that infinity
}

// A result that is a plain number (NaN, the null, simply carries through the arithmetic).
const inNumbers = (type: 'int', f: (p: number, q: number) => number): Rule => (x, y) =>
  atom(type, f(x.value as number, y.value as number))

const plus = (p: bigint, q: bigint): bigint => p + q
const minus = (p: bigint, q: bigint): bigint => p - q
const minusNumbers = (p: number, q: number): number => p - q

// The rules for two temporal operands, looked up by "<op><left type>,<right type>".
const PAIR_RULES: Record<string, Rule> = {
  '+timestamp,timespan': inNanos('timestamp', plus),
  '+timespan,timestamp': inNanos('timestamp', plus),
  '-timestamp,timespan': inNanos('timestamp', minus),
  '-timestamp,timestamp': inNanos('timespan', minus),
  '+timespan,timespan': inNanos('timespan', plus),
  '-timespan,timespan': inNanos('timespan', minus),
  '+date,timespan': inNanos('timestamp', plus),
  '+timespan,date': inNanos('timestamp', plus),
  '+date,time': inNanos('timestamp', plus),
  '+time,date': inNanos('timestamp', plus),
  '-date,timespan': inNanos('timestamp', minus),
  '-date,time': inNanos('timestamp', minus),
  '+date,minute': inNanos('timestamp', plus),
  '+minute,date': inNanos('timestamp', plus),
  '-date,minute': inNanos('timestamp', minus),
  '+date,second': inNanos('timestamp', plus),
  '+second,date': inNanos('timestamp', plus),
  '-date,second': inNanos('timestamp', minus),
  '-date,date': inNumbers('int', minusNumbers),
  '-month,month': inNumbers('int', minusNumbers),
}

// The clock types (minute, second, time) in nanoseconds per unit; the finer of two clock types wins.
type ClockType = 'minute' | 'second' | 'time'
const CLOCK_UNIT: Record<ClockType, bigint> = { minute: NS_PER_MINUTE, second: NS_PER_SECOND, time: NS_PER_MS }
const CLOCK_TYPES = Object.keys(CLOCK_UNIT) as ClockType[]
const finer = (a: ClockType, b: ClockType): ClockType => (CLOCK_UNIT[a] <= CLOCK_UNIT[b] ? a : b)

// Two clock atoms combined as nanoseconds, then counted again in the units of the result type.
const clockRule = (type: ClockType, f: (p: bigint, q: bigint) => bigint): Rule => (x, y) => {
  const [p, q] = [nanos(x), nanos(y)]
  const isNull = p === NULL_NS || q === NULL_NS
  return atom(type, isNull ? NaN : Number(f(p, q) / CLOCK_UNIT[type])) // Number(...) turns a BigInt into a number
}

// Registers the rules for every pair of clock types, and for a timestamp or timespan with a clock type.
for (const a of CLOCK_TYPES) {
  for (const b of CLOCK_TYPES) {
    PAIR_RULES[`+${a},${b}`] = clockRule(finer(a, b), plus)
    PAIR_RULES[`-${a},${b}`] = clockRule(finer(a, b), minus)
  }
  PAIR_RULES[`+timestamp,${a}`] = inNanos('timestamp', plus) // p+u, p+v, p+t are timestamps
  PAIR_RULES[`+${a},timestamp`] = inNanos('timestamp', plus)
  PAIR_RULES[`-timestamp,${a}`] = inNanos('timestamp', minus)
  PAIR_RULES[`+timespan,${a}`] = inNanos('timespan', plus) // n+u, n+v, n+t are timespans
  PAIR_RULES[`+${a},timespan`] = inNanos('timespan', plus)
  PAIR_RULES[`-timespan,${a}`] = inNanos('timespan', minus)
  PAIR_RULES[`-${a},timespan`] = inNanos('timespan', minus)
}

// A temporal atom moved by a whole number of its own units (a date by days, a timestamp by nanoseconds ...).
function shift(t: QAtom, n: number): QAtom {
  if (isNanosecondType(t.type)) {
    const isNull = isNullAtom(t) || !Number.isFinite(n) // a null or infinite count gives a null
    return atom(t.type, isNull ? NULL_NS : (t.value as bigint) + BigInt(n))
  }
  return atom(t.type, (t.value as number) + n)
}

// A timespan multiplied by a whole number.
function scale(span: QAtom, n: number): QAtom {
  const isNull = isNullAtom(span) || !Number.isFinite(n)
  return atom('timespan', isNull ? NULL_NS : (span.value as bigint) * BigInt(n))
}

// Negate a temporal atom (neg 0D01:00 is -0D01:00); nulls stay null.
export function negateTemporal(a: QAtom): QAtom {
  if (isNullAtom(a)) return a
  return atom(a.type, typeof a.value === 'bigint' ? -a.value : -(a.value as number))
}

// The result of `a op b` when at least one side is a date or time; undefined when q has no such rule ('type).
export function temporalArithmetic(op: TemporalOp, a: QAtom, b: QAtom): QAtom | undefined {
  const [aIsTime, bIsTime] = [isTemporalType(a.type), isTemporalType(b.type)]
  if (aIsTime && bIsTime) return PAIR_RULES[`${op}${a.type},${b.type}`]?.(a, b)
  if (aIsTime && isIntegralType(b.type)) return withNumber(op, a, b.value as number)
  if (bIsTime && isIntegralType(a.type) && op !== '-') return withNumber(op, b, a.value as number)
  return undefined
}

// Whether moving the temporal atom by `delta` leaves it where it is: an infinity moved further out (up for +0W,
// down for -0W) stays an infinity. Moving it back in, as in 0Wd-1, gives an ordinary (huge) value.
const staysInfinite = (t: QAtom, delta: number): boolean => {
  const sign = infinitySign(t.type, t.value)
  return sign !== 0 && sign * delta >= 0
}

// A temporal atom with a plain whole number: shifted by it (+ -), or a timespan multiplied by it (*).
function withNumber(op: TemporalOp, t: QAtom, n: number): QAtom | undefined {
  if (op !== '*' && staysInfinite(t, op === '-' ? -n : n)) return t // 0Wm+1 is 0Wm: nothing is above infinity
  if (op === '*') return t.type === 'timespan' ? scale(t, n) : undefined
  return shift(t, op === '-' ? -n : n)
}
