import { NULL_NS } from '../types/info'
import {
  daysFromCivil, isValidCivil, monthsFromYearMonth, NS_PER_DAY, NS_PER_HOUR, NS_PER_MINUTE, NS_PER_SECOND,
} from './calendar'

// Parsers for the text of temporal values, used by literals ("2024.01.15") and tok ("D"$"2024.01.15").
// An invalid text gives NaN (or NULL_NS for nanosecond types): q's null of that type.

// A parsed clock: hours, minutes, seconds and the fraction of a second as 9 digits of nanoseconds.
interface Clock {
  hours: number
  minutes: number
  seconds: number
  nanos: bigint
}

// hh:mm, hh:mm:ss or hh:mm:ss.fraction (up to 9 fraction digits; more are cut off).
const CLOCK_RE = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d*))?)?$/

export function parseClock(text: string): Clock | undefined {
  const match = CLOCK_RE.exec(text)
  if (!match) return undefined
  const [hours, minutes, seconds] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)]
  if (hours > 23 || minutes > 59 || seconds > 59) return undefined // 25:00:00 and 09:61 are not times
  const nanos = BigInt((match[4] ?? '').padEnd(9, '0').slice(0, 9))
  return { hours, minutes, seconds, nanos }
}

const clockNanos = (c: Clock): bigint =>
  BigInt(c.hours) * NS_PER_HOUR + BigInt(c.minutes) * NS_PER_MINUTE + BigInt(c.seconds) * NS_PER_SECOND + c.nanos

// "2024.01.15" or "2024-01-15" -> days since 2000.01.01
export function parseDate(text: string): number {
  const match = /^(\d{4})[.-](\d{2})[.-](\d{2})$/.exec(text)
  if (!match) return NaN
  const civil = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  return isValidCivil(civil) ? daysFromCivil(civil) : NaN
}

// "2024.01" or "2024.01m" -> months since 2000.01
export function parseMonth(text: string): number {
  const match = /^(\d{4})[.-](\d{2})m?$/.exec(text)
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return NaN
  return monthsFromYearMonth(Number(match[1]), Number(match[2]))
}

// A clock text turned into a number with `convert`, or NaN when it is not a valid clock.
const fromClock = (text: string, convert: (c: Clock) => number): number => {
  const clock = parseClock(text)
  return clock ? convert(clock) : NaN
}

export const parseMinute = (text: string): number => fromClock(text, (c) => c.hours * 60 + c.minutes)
export const parseSecond = (text: string): number => fromClock(text, (c) => c.hours * 3600 + c.minutes * 60 + c.seconds)
export const parseTime = (text: string): number =>
  fromClock(text, (c) => (c.hours * 3600 + c.minutes * 60 + c.seconds) * 1000 + Number(c.nanos / 1_000_000n))

// "0D09:30:00.5" -> nanoseconds. The clock after the D may be missing or shortened to hours.
export function parseTimespan(text: string): bigint {
  const match = /^(-?)(\d+)D(.*)$/.exec(text)
  if (!match) return NULL_NS
  const clockText = match[3] === '' ? '00:00' : match[3].length === 2 ? `${match[3]}:00` : match[3]
  const clock = parseClock(clockText)
  if (!clock) return NULL_NS
  const total = BigInt(match[2]) * NS_PER_DAY + clockNanos(clock)
  return match[1] === '-' ? -total : total
}

// "2024.01.15D09:30:00.5" -> nanoseconds since 2000.01.01
export function parseTimestamp(text: string): bigint {
  const [datePart, clockPart = '00:00'] = text.split('D')
  const days = parseDate(datePart)
  const clock = parseClock(clockPart.length === 2 ? `${clockPart}:00` : clockPart)
  if (Number.isNaN(days) || !clock) return NULL_NS
  return BigInt(days) * NS_PER_DAY + clockNanos(clock)
}
