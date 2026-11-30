import { QError } from '../errors'
import { plainAtomText } from '../format'
import { TYPE_INFO } from '../types/info'
import {
  bool, dict, emptyVector, isAtom, isNullAtom, list, longs, short, str, sym, syms, toItems,
  type ApplyFn, type BuiltinTable, type QAtom, type QValue,
} from '../values'
import type { Session } from '../environment'
import { mapAtoms } from './arithmetic'
import { variableNamed } from './dictTable'

// type x: negative for an atom, positive for a vector, 0 for a general list, 98 for a table, 99 for a dict.
// The number comes back as a short (5h), as in q; the codes per type are in types/info.ts.
function typeNumber(x: QValue): number {
  switch (x.tag) {
    case 'atom':
      return -TYPE_INFO[x.type].code
    case 'vector':
      return TYPE_INFO[x.type].code
    case 'list':
      return 0
    case 'table':
      return 98
    case 'dict':
    case 'keyed':
      return 99
    case 'null':
      return 101
    case 'lambda':
      return 100
    case 'projection':
      return 104
    case 'derived':
      return 106
    case 'builtin':
      return 102
  }
}

// key x: the keys of a dict or keyed table; for a long n, the list 0..n-1; for a vector, the name of its type.
function key(x: QValue): QValue {
  if (x.tag === 'dict') return x.keys
  if (x.tag === 'keyed') return x.key
  if (x.tag === 'table') return emptyVector('symbol') // a plain table has no key columns
  if (x.tag === 'vector') return sym(x.type) // the type names are q's own: long, float, symbol ...
  if (isAtom(x) && x.type === 'long' && !isNullAtom(x)) return longs(Array.from({ length: x.value as number }, (_, i) => i))
  throw new QError('type')
}

// value x: the values of a dict, or the value part of a keyed table.
function value(x: QValue): QValue {
  if (x.tag === 'dict') return x.values
  if (x.tag === 'keyed') return x.value
  if (x.tag === 'table') return list(x.cols)
  throw new QError('type')
}

// keys t: the names of the key columns (none for a plain table). A symbol names a table variable.
function keys(x: QValue, _apply: ApplyFn, session: Session): QValue {
  const table = isAtom(x) && x.type === 'symbol' ? variableNamed(session, x.value as string) : x
  if (table.tag === 'keyed') return syms(table.key.names)
  if (table.tag === 'table') return emptyVector('symbol')
  throw new QError('type')
}

// cols t: the names of all the columns.
function cols(x: QValue): QValue {
  if (x.tag === 'keyed') return syms([...x.key.names, ...x.value.names])
  if (x.tag === 'table') return syms(x.names)
  throw new QError('type')
}

// The text of one atom, such as "42" or "2.5" (a null gives the empty string).
function atomText(a: QAtom): string {
  if (isNullAtom(a)) return ''
  if (a.type === 'boolean') return String(a.value) // plainAtomText would add the b suffix
  const text = plainAtomText(a.type, a.value) // numbers and dates print without any type suffix
  return a.type === 'month' ? text.replace(/m$/, '') : text // and months without their m
}

// string x: each atom as text, so a char vector gives one 1-char string per char (not the no-op it looks like);
// other lists give one string per item, and a dictionary keeps its keys.
function string(x: QValue): QValue {
  if (isAtom(x)) return str(atomText(x))
  if (x.tag === 'dict') return dict(x.keys, string(x.values))
  if (x.tag === 'vector' || x.tag === 'list') return list(toItems(x).map(string))
  throw new QError('type')
}

export const metaBuiltins: BuiltinTable = {
  type: { monad: (x) => short(typeNumber(x)) },
  key: { monad: key },
  value: { monad: value },
  keys: { monad: keys },
  cols: { monad: cols },
  null: { monad: (x) => mapAtoms(x, (a) => bool(isNullAtom(a)), 'boolean') },
  string: { monad: string },
}
