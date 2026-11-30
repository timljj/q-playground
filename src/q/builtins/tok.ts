import { QError } from '../errors'
import { fitsType, temporalAtom } from '../literals'
import {
  parseDate, parseMinute, parseMonth, parseSecond, parseTime, parseTimespan, parseTimestamp,
} from '../temporal/parse'
import { TYPE_INFO } from '../types/info'
import { atom, char, fromItems, isAtom, nullOf, sym, type QAtom, type QType, type QValue } from '../values'

// Tok: "I"$"42" reads a string as a value of a type, and `$"abc" (or "S"$"abc") makes a symbol.
// Text that is not a valid value of the type gives that type's null, as in q.

// Whole numbers and decimal numbers as they may appear in text.
const WHOLE_RE = /^-?\d+$/
const DECIMAL_RE = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

// A clock written as bare digits (hhmm, hhmmss, hhmmssfff...) with its colons and decimal point put in,
// so "123456789" becomes "12:34:56.789". Text that is not all digits is returned as it is.
function withColons(text: string): string {
  if (!/^\d{4,}$/.test(text)) return text
  const [hours, minutes, seconds, fraction] = [text.slice(0, 2), text.slice(2, 4), text.slice(4, 6), text.slice(6)]
  const clock = `${hours}:${minutes}${seconds ? `:${seconds}` : ''}`
  return fraction ? `${clock}.${fraction}` : clock
}

// A timespan text with its "0D" day part filled in when it was left out ("12:34:56" or "123456123987654").
const timespanText = (text: string): string => (text.includes('D') ? text : `0D${withColons(text)}`)

// One string read as a value of `type`.
function tokText(type: QType, raw: string): QAtom {
  const text = raw.trim()
  switch (type) {
    case 'symbol':
      return sym(text) // leading and trailing blanks are removed
    case 'boolean':
      return atom('boolean', /^[txyTXY1]/.test(text) ? 1 : 0) // t, x, y and 1 mean true
    case 'byte':
      return atom('byte', /^[0-9a-f]{1,2}$/i.test(text) ? parseInt(text, 16) : 0)
    case 'short':
    case 'int':
    case 'long': {
      const n = Number(text)
      return atom(type, WHOLE_RE.test(text) && fitsType(type, n) ? n : NaN)
    }
    case 'real':
    case 'float': {
      const n = DECIMAL_RE.test(text) ? parseFloat(text) : NaN
      return atom(type, type === 'real' ? Math.fround(n) : n)
    }
    case 'char':
      return text.length === 1 ? char(text) : nullOf('char')
    case 'date':
      return temporalAtom(type, parseDate(text))
    case 'month':
      return temporalAtom(type, parseMonth(text))
    case 'minute':
      return temporalAtom(type, parseMinute(withColons(text)))
    case 'second':
      return temporalAtom(type, parseSecond(withColons(text)))
    case 'time':
      return temporalAtom(type, parseTime(withColons(text)))
    case 'timestamp':
      return temporalAtom(type, parseTimestamp(text))
    case 'timespan':
      return temporalAtom(type, parseTimespan(timespanText(text)))
  }
}

// "I"$ applied to a string (a char vector or a single char) or to a list of strings (one result each).
export function tok(type: QType, y: QValue): QValue {
  if (isAtom(y) && y.type === 'char') return tokText(type, y.value as string)
  if (y.tag === 'vector' && y.type === 'char') return tokText(type, y.items.join(''))
  if (y.tag === 'list') return fromItems(y.items.map((item) => tok(type, item)))
  throw new QError('type')
}

// The type for a cast or tok letter, in either case (undefined when no type uses it).
export const typeOfLetter = (letter: string): QType | undefined =>
  (Object.keys(TYPE_INFO) as QType[]).find((type) => TYPE_INFO[type].letter === letter.toLowerCase())
