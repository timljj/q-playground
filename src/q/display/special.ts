import { infinitySign, isNullValue, TYPE_INFO } from '../types/info'
import type { AtomValue, QType } from '../values'

// The text of a null or an infinity such as 0N, 0Nh, 0n, -0W or 0Wd; undefined for an ordinary value.
// `standalone` is true for a lone atom (it shows its type letter: 0Nh) and false inside a vector or table cell,
// where the type is already clear from the rest of the vector (0N).
export function specialText(type: QType, value: AtomValue, standalone: boolean): string | undefined {
  if (type === 'symbol' || type === 'char') return undefined // the null symbol and the space show as blanks
  const isNull = isNullValue(type, value)
  const sign = infinitySign(type, value)
  if (!isNull && sign === 0) return undefined
  const kind = isNull ? 'N' : 'W'
  const prefix = sign < 0 ? '-' : ''
  if (type === 'float') return `${prefix}0${isNull ? 'n' : 'w'}`
  const alwaysLettered = TYPE_INFO[type].storage === 'bigint' || ['month', 'date', 'minute', 'second', 'time'].includes(type)
  const letter = type === 'long' || !(standalone || alwaysLettered) ? '' : TYPE_INFO[type].letter
  return `${prefix}0${kind}${letter}`
}
