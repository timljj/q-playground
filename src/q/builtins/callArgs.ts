import { QError } from '../errors'
import { isFunction, type QValue } from '../values'

// Check the arguments of an iterator call (such as f/ or f') and return them, all present:
// at least one argument, a function to apply, and no skipped argument (else a q error).
export function completeArgs(fn: QValue, args: (QValue | undefined)[]): QValue[] {
  if (args.length < 1) throw new QError('rank')
  if (!isFunction(fn)) throw new QError('type')
  if (args.some((a) => a === undefined)) throw new QError('nyi') // a skipped argument like f/[;x]
  return args as QValue[] // safe: the line above proved that no item is undefined
}
