import {
  civilFromDays, floorDiv, NS_PER_DAY, NS_PER_HOUR, NS_PER_MINUTE, NS_PER_SECOND, yearMonthFromMonths,
} from '../temporal/calendar'

const pad = (n: number | bigint, width = 2): string => String(n).padStart(width, '0')

// Text of the (valid, non-null) value of each temporal type. Nulls and infinities are handled elsewhere.

// The first and last years q can show; a date outside them displays as 0000.00.00.
const FIRST_YEAR = 1
const LAST_YEAR = 9999

export function dateText(days: number): string {
  const { year, month, day } = civilFromDays(days)
  // NaN means the day count is beyond what JavaScript dates can hold
  if (!(year >= FIRST_YEAR && year <= LAST_YEAR)) return '0000.00.00'
  return `${pad(year, 4)}.${pad(month)}.${pad(day)}`
}

export function monthText(months: number): string {
  const { year, month } = yearMonthFromMonths(months)
  return `${pad(year, 4)}.${pad(month)}m`
}

// A negative clock value is written with one minus sign in front of the text of its size (-00:30).
const signOf = (n: number): string => (n < 0 ? '-' : '')

export const minuteText = (minutes: number): string => {
  const size = Math.abs(minutes)
  return `${signOf(minutes)}${pad(Math.floor(size / 60))}:${pad(size % 60)}`
}

export const secondText = (seconds: number): string => {
  const size = Math.abs(seconds)
  return `${signOf(seconds)}${pad(Math.floor(size / 3600))}:${pad(Math.floor(size / 60) % 60)}:${pad(size % 60)}`
}

export const timeText = (ms: number): string => {
  const size = Math.abs(ms)
  return `${signOf(ms)}${secondText(Math.floor(size / 1000))}.${pad(size % 1000, 3)}`
}

// hh:mm:ss.nnnnnnnnn for a count of nanoseconds inside one day (or a timespan's remainder).
function clockText(ns: bigint): string {
  const hours = ns / NS_PER_HOUR
  const minutes = (ns % NS_PER_HOUR) / NS_PER_MINUTE
  const seconds = (ns % NS_PER_MINUTE) / NS_PER_SECOND
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(ns % NS_PER_SECOND, 9)}`
}

// 2024.01.15D09:30:00.123456789
export function timestampText(ns: bigint): string {
  const days = floorDiv(ns, NS_PER_DAY)
  return `${dateText(Number(days))}D${clockText(ns - days * NS_PER_DAY)}`
}

// 0D09:30:00.000000000, with a leading minus for negative spans
export function timespanText(ns: bigint): string {
  const size = ns < 0n ? -ns : ns
  return `${ns < 0n ? '-' : ''}${size / NS_PER_DAY}D${clockText(size % NS_PER_DAY)}`
}
