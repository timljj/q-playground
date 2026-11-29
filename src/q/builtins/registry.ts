import type { BuiltinTable } from '../values'
import { aggregateBuiltins } from './aggregates'
import { arithmeticBuiltins } from './arithmetic'
import { compareBuiltins } from './compare'
import { dictTableBuiltins } from './dictTable'
import { listBuiltins } from './lists'

// Every built-in verb and keyword, looked up by its name (`+`, `til`, ...).
// (`each` is added by the evaluator because it must call back into it.)
export const baseBuiltins: BuiltinTable = {
  ...arithmeticBuiltins,
  ...compareBuiltins,
  ...listBuiltins,
  ...aggregateBuiltins,
  ...dictTableBuiltins,
}
