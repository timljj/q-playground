import { describe } from 'vitest'
import { check } from '../roundA/util'

describe('running aggregates keep their numeric type', () => {
  check([
    ['sums 1 2 3i', '1 3 6i'],
    ['sums 1 2 3h', '1 3 6i'], // shorts sum to ints (changed in fix round 2)
    ['sums 1 2 3', '1 3 6'],
    ['sums 1 2 3f', '1 3 6f'],
    ['sums 1 2 3e', '1 3 6e'],
    ['sums 101b', '1 1 2i'],
    ['sums 5i', '5i'],
    ['sums `int$()', '`int$()'],
    ['prds 1 2 3 4i', '1 2 6 24i'],
    ['prds 1 2 3 4h', '1 2 6 24i'],
    ['prds 1 2 3 4', '1 2 6 24'],
    ['prds 1 2 3 4f', '1 2 6 24f'],
    ['maxs 3 1 4i', '3 3 4i'],
    ['mins 3 1 4h', '3 1 1h'],
    ['deltas 1 3 6i', '1 2 3i'],
    ['type sums 1 2 3i', '6h'],
  ])
})
