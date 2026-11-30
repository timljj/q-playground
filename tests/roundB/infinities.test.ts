import { describe } from 'vitest'
import { check } from '../roundA/util'

describe('infinities: literals, display, comparison and arithmetic', () => {
  check([
    ['0W', '0W'],
    ['-0W', '-0W'],
    ['0Wj', '0W'],
    ['0Nj', '0N'],
    ['0Wi', '0Wi'],
    ['-0Wi', '-0Wi'],
    ['0Wh', '0Wh'],
    ['-0Wh', '-0Wh'],
    ['0w', '0w'],
    ['-0w', '-0w'],
    ['0We', '0We'],
    ['0Wd', '0Wd'],
    ['0Wp', '0Wp'],
    ['-0Wp', '-0Wp'],
    ['0Wn', '0Wn'],
    ['1 0W 3', '1 0W 3'],
    ['type 0W', '-7h'],
    ['type 0w', '-9h'],
    ['type 0Wi', '-6h'],
    ['type 0Wh', '-5h'],
  ])
  check([
    ['0W>5', '1b'],
    ['-0W<5', '1b'],
    ['0N<-0W', '1b'], // null sorts below everything, including -0W
    ['0W=0W', '1b'],
    ['0w>1e300', '1b'],
    ['0W+1', '0W'],
    ['neg 0W', '-0W'],
    ['neg 0w', '-0w'],
    ['0w+5', '0w'],
    ['0Wi+5i', '-2147483644i'],
    ['0Wi+1i', '0Ni'], // wraps onto int_min, which is the int null
    ['0Wh+1h', '32768i'], // shorts add as ints (changed in fix round 2)
    ['max 3 0W 1', '0W'],
    ['min -0W 4', '-0W'],
  ])
})

describe('max and min of nothing', () => {
  check([
    ['max til 0', '-0W'],
    ['min til 0', '0W'],
    ['max 0#0.0', '-0w'],
    ['min 0#0.0', '0w'],
    ['max 0N 0N', '-0W'],
    ['min 0N 0N', '0W'],
    ['max 3 0N 1', '3'],
    ['min 3 0N 1', '1'],
    ['max 0n 0n', '-0w'],
    ['max 1 2.5 0n', '2.5'],
  ])
})
