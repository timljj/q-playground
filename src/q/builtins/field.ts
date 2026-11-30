import { QError } from '../errors'
import type { FieldName } from '../temporal/fields'
import { isTemporalType } from '../types/info'
import type { QType, QValue } from '../values'
import { dollarSymbol } from './cast'

// Types that hold a calendar date (a timestamp has both a date and a time of day).
const HAS_DATE: QType[] = ['date', 'month', 'timestamp']

// The type of the atoms or vector items inside a value (undefined for anything else).
const typeOf = (v: QValue): QType | undefined => (v.tag === 'atom' || v.tag === 'vector' ? v.type : undefined)

// `.mm` means the month of a date and the minute of a time (what the docs show for dates and times).
// Which one a timestamp gives is unconfirmed against real q: here its date counts, so it is the month.
function castName(field: FieldName, type: QType): string {
  if (field === 'mm') return HAS_DATE.includes(type) ? 'mm' : 'uu'
  return field
}

// t.minute, d.year ...: part of a temporal atom or vector, using the same code as `part$x and `type$x.
export function temporalField(field: FieldName, value: QValue): QValue {
  const type = typeOf(value)
  if (type === undefined || !isTemporalType(type)) throw new QError('type')
  return dollarSymbol(castName(field, type), value)
}
