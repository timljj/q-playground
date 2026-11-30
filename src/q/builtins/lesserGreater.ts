import { QError } from '../errors'
import { atom, dict, fromItems, isAtom, isNullAtom, toItems, type BuiltinTable, type QAtom, type QDict, type QType, type QValue } from '../values'
import { atomwise, isNumericType, promote, type AtomOp } from './arithmetic'
import { atomsEqual, category, compareValues } from './compare'
import { joinKeyed } from './dictTable'
import { where } from './lists'
import { reverse } from './sorting'

// The type of the result when two atoms are combined: equal types stay as they are, a wider numeric type
// wins over a narrower one (float over long), and any other pair keeps the left type.
function resultType(a: QType, b: QType): QType {
  if (!isNumericType(a) || a === b) return a
  return promote(a, b)
}

// Builds the atom operation for & (sign -1: the smaller wins) and | (sign +1: the larger wins).
// Nulls sort below everything, so 0N&5 is 0N but 0N|5 is 5.
function extremeOf(sign: -1 | 1): AtomOp {
  return (a, b) => {
    if (category(a.type) !== category(b.type)) throw new QError('type')
    const winner = compareValues(b.value, a.value) * sign > 0 ? b : a
    return atom(resultType(a.type, b.type), winner.value)
  }
}

// x^y: where y is null, use x instead. The result type is the wider of the two.
const fillAtoms: AtomOp = (filler: QAtom, a: QAtom) => {
  if (category(filler.type) !== category(a.type)) throw new QError('type')
  const winner = isNullAtom(a) ? filler : a
  return atom(resultType(filler.type, a.type), winner.value)
}

// d1^d2: the entries of d2 are added to d1, except that a null value in d2 leaves the value in d1 alone.
function fillDicts(x: QDict, y: QDict): QValue {
  const knownKeys = toItems(x.keys)
  const hasKey = (key: QValue): boolean => knownKeys.some((k) => isAtom(k) && isAtom(key) && atomsEqual(k, key))
  const [yKeys, yValues] = [toItems(y.keys), toItems(y.values)]
  // the positions of the entries of y that count: everything except a null value for a key x already has
  const counted = yKeys.map((_, i) => i).filter((i) => !(isAtom(yValues[i]) && isNullAtom(yValues[i] as QAtom) && hasKey(yKeys[i])))
  return joinKeyed(x, dict(fromItems(counted.map((i) => yKeys[i])), fromItems(counted.map((i) => yValues[i])))) as QValue
}

export const lesserAtoms = extremeOf(-1)
export const greaterAtoms = extremeOf(1)

export const lesserGreaterBuiltins: BuiltinTable = {
  '&': { monad: where, dyad: (x, y) => atomwise(x, y, lesserAtoms) },
  '|': { monad: reverse, dyad: (x, y) => atomwise(x, y, greaterAtoms) },
  '^': { dyad: (x, y) => (x.tag === 'dict' && y.tag === 'dict' ? fillDicts(x, y) : atomwise(x, y, fillAtoms)) },
}
