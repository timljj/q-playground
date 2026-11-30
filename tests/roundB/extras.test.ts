import { describe } from 'vitest'
import { check } from '../roundA/util'

describe('new types inside tables, lists and aggregates', () => {
  check([
    ['([]a:1 2h;b:09:30 10:00;c:0N 5;d:0w 1.5)', 'a b     c  d\n--------------\n1 09:30 0N 0w\n2 10:00 5  1.5'],
    ['1 2 3h,4h', '1 2 3 4h'],
    ['0Nh,1h', '0N 1h'],
    ['abs -3h', '3h'],
    ['1h&2i', '1i'],
    ['avg 1 2 3i', '2f'],
    ['distinct 1 1 2h', '1 2h'],
    ['2024.01.15D10:00:00.5+1', '2024.01.15D10:00:00.500000001'],
    ['12:00:00.123456789', '0D12:00:00.123456789'],
    ['`minute$0D12:30', '12:30'],
    ['`int$0w', '0Wi'],
    ['`long$0w', '0W'],
    ['`date$0Nd', '0Nd'],
  ])
})
