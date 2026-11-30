// Calendar arithmetic shared by the lexer, the display code and casts.
// q counts dates as days since 2000.01.01, months since 2000.01 and timestamps as nanoseconds since 2000.01.01.

export const MS_PER_DAY = 86_400_000
// BigInt literals end in n. These are the nanosecond sizes of the common time units.
export const NS_PER_MS = 1_000_000n
export const NS_PER_SECOND = 1_000_000_000n
export const NS_PER_MINUTE = 60n * NS_PER_SECOND
export const NS_PER_HOUR = 60n * NS_PER_MINUTE
export const NS_PER_DAY = 24n * NS_PER_HOUR

// Milliseconds since 1970 for a calendar day (month counts from 0, as in JavaScript).
// Date.UTC(year, ...) would read the years 0-99 as 1900-1999, so we build the date and then set its full year,
// which keeps years 1-99 as they are.
function utcMilliseconds(year: number, monthIndex: number, day: number): number {
  const moment = new Date(0) // 1970.01.01 00:00:00 UTC
  moment.setUTCFullYear(year, monthIndex, day)
  return moment.getTime()
}

// This is where q's calendar starts.
const Q_EPOCH_MS = utcMilliseconds(2000, 0, 1)

export interface Civil {
  year: number
  month: number // 1-12
  day: number // 1-31
}

// Whether y-m-d is a real calendar day (rejects 2024.02.30 and 2023.02.29).
export function isValidCivil({ year, month, day }: Civil): boolean {
  if (month < 1 || month > 12 || day < 1) return false
  const daysInMonth = new Date(utcMilliseconds(year, month, 0)).getUTCDate() // day 0 of next month = last day of this one
  return day <= daysInMonth
}

// Days since 2000.01.01 for a calendar day.
export const daysFromCivil = ({ year, month, day }: Civil): number =>
  (utcMilliseconds(year, month - 1, day) - Q_EPOCH_MS) / MS_PER_DAY

// The calendar day for a number of days since 2000.01.01.
export function civilFromDays(days: number): Civil {
  const d = new Date(Q_EPOCH_MS + days * MS_PER_DAY)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

// Months since 2000.01 for a year and month (1-12).
export const monthsFromYearMonth = (year: number, month: number): number => (year - 2000) * 12 + (month - 1)

export function yearMonthFromMonths(months: number): { year: number; month: number } {
  return { year: 2000 + Math.floor(months / 12), month: (((months % 12) + 12) % 12) + 1 }
}

// BigInt division that rounds towards minus infinity (the / operator on BigInts rounds towards zero).
export function floorDiv(a: bigint, b: bigint): bigint {
  const quotient = a / b
  return a % b !== 0n && a < 0n !== b < 0n ? quotient - 1n : quotient
}
