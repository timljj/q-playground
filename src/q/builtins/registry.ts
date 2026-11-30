import type { BuiltinTable } from '../values'
import { aggregateBuiltins } from './aggregates'
import { applyBuiltins } from './applyOps'
import { arithmeticBuiltins } from './arithmetic'
import { castBuiltins } from './cast'
import { compareBuiltins } from './compare'
import { dictTableBuiltins } from './dictTable'
import { dropBuiltins } from './drop'
import { findBuiltins } from './find'
import { lesserGreaterBuiltins } from './lesserGreater'
import { listBuiltins } from './lists'
import { mathBuiltins } from './math'
import { metaBuiltins } from './meta'
import { runningBuiltins } from './running'
import { setOpsBuiltins } from './setOps'
import { sortingBuiltins } from './sorting'
import { statsBuiltins } from './stats'
import { stringBuiltins } from './strings'
import { takeBuiltins } from './take'

// Every built-in verb and keyword, looked up by its name (`+`, `til`, ...).
// (`each` and `peach` are added by the evaluator because they live with the other iterators.)
export const baseBuiltins: BuiltinTable = {
  ...arithmeticBuiltins,
  ...castBuiltins,
  ...mathBuiltins,
  ...compareBuiltins,
  ...lesserGreaterBuiltins,
  ...listBuiltins,
  ...takeBuiltins,
  ...findBuiltins,
  ...dropBuiltins,
  ...applyBuiltins,
  ...sortingBuiltins,
  ...setOpsBuiltins,
  ...runningBuiltins,
  ...aggregateBuiltins,
  ...statsBuiltins,
  ...stringBuiltins,
  ...metaBuiltins,
  ...dictTableBuiltins,
}
