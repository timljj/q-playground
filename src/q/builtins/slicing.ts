import { QError } from '../errors'
import { count, dict, fromItems, isTable, toItems, vec, type QValue } from '../values'
import { selectRows } from './dictTable'

// The items from position `from` up to (not including) `to`, clamped to the list.
// A typed vector stays typed (even when empty); a general list stays general.
// A dictionary is sliced by entries and a table by rows.
export function sliceOf(source: QValue, from: number, to: number): QValue {
  if (source.tag === 'dict') return dict(sliceOf(source.keys, from, to), sliceOf(source.values, from, to))
  if (isTable(source)) {
    const start = Math.max(0, from)
    const end = Math.min(count(source), Math.max(start, to))
    return selectRows(source, Array.from({ length: end - start }, (_, i) => start + i))
  }
  if (source.tag !== 'vector' && source.tag !== 'list') throw new QError('type')
  const start = Math.max(0, from)
  const end = Math.min(source.items.length, Math.max(start, to))
  if (source.tag === 'vector') return vec(source.type, source.items.slice(start, end))
  return fromItems(toItems(source).slice(start, end))
}
