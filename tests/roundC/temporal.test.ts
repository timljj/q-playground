import { describe } from 'vitest'
import { check } from '../roundA/util'

describe('time fields', () => {
  check([
    ['t:09:30:15.250\nt.hh', '9i'],
    ['t:09:30:15.250\nt.mm', '30i'],
    ['t:09:30:15.250\nt.ss', '15i'],
    ['t:09:30:15.250\nt.uu', '30i'],
    ['t:09:30:15.250\nt.minute', '09:30'],
    ['t:09:30:15.250\nt.second', '09:30:15'],
    ['t:09:30:15.250\nt.time', '09:30:15.250'],
    ['t:09:30:15.250\nt.date', "'type"],
    ['t:09:30:15.250\nt.year', "'type"],
  ])
})

describe('date fields', () => {
  check([
    ['d:2024.03.15\nd.year', '2024i'],
    ['d:2024.03.15\nd.mm', '3i'],
    ['d:2024.03.15\nd.dd', '15i'],
    ['d:2024.03.15\nd.month', '2024.03m'],
    ['d:2024.03.15\nd.date', '2024.03.15'],
    ['d:2024.03.15\nd.hh', "'type"],
    ['d:2024.03.15\nd.minute', "'type"],
  ])
})

describe('timestamp, timespan and month fields', () => {
  check([
    ['p:2024.03.15D10:30:45.123456789\np.date', '2024.03.15'],
    ['p:2024.03.15D10:30:45.123456789\np.time', '10:30:45.123'],
    ['p:2024.03.15D10:30:45.123456789\np.hh', '10i'],
    ['p:2024.03.15D10:30:45.123456789\np.ss', '45i'],
    ['p:2024.03.15D10:30:45.123456789\np.minute', '10:30'],
    ['p:2024.03.15D10:30:45.123456789\np.second', '10:30:45'],
    ['p:2024.03.15D10:30:45.123456789\np.month', '2024.03m'],
    ['p:2024.03.15D10:30:45.123456789\np.year', '2024i'],
    ['p:2024.03.15D10:30:45.123456789\np.dd', '15i'],
    // unconfirmed against real q: .mm gives the month when the value has a date
    ['p:2024.03.15D10:30:45.123456789\np.mm', '3i'],
    ['s:0D10:30:45.5\ns.hh', '10i'],
    ['s:0D10:30:45.5\ns.mm', '30i'],
    ['s:0D10:30:45.5\ns.ss', '45i'],
    ['s:0D10:30:45.5\ns.minute', '10:30'],
    ['m:2024.03m\nm.year', '2024i'],
    ['m:2024.03m\nm.mm', '3i'],
    ['m:2024.03m\nm.date', '2024.03.01'],
  ])
})

describe('fields on vectors, in functions and on columns', () => {
  check([
    ['v:09:30 10:45 23:59\nv.hh', '9 10 23i'],
    ['v:09:30 10:45 23:59\nv.minute', '09:30 10:45 23:59'],
    ['v:2024.03.15 2025.01.02\nv.year', '2024 2025i'],
    ['{x.hh}09:30', '9i'],
    ['{[t] t.mm}10:45', '45i'],
    ['t:([] time:09:30:00 09:45:30; v:1 2)\nselect time.hh from t', 'hh\n--\n9\n9'],
    ['t:([] time:09:30:00 09:45:30; v:1 2)\nselect from t where time.mm>40', 'time     v\n----------\n09:45:30 2'],
    ['select n:count i by 5 xbar time.minute from trade', 'minute| n\n------| --\n09:30 | 17\n09:35 | 3'],
    ['select first time.minute by sym from trade where sym=`AAPL', 'sym | minute\n----| ------\nAAPL| 09:30'],
  ])
})

describe('dot notation leaves other dots alone', () => {
  check([
    ['x:1 2 3\nx.hh', "'type"],
    ['d:`a`b!1 2\nd.hh', "'type"],
    ['`a.b', '`a.b'],
    ['`a.hh', '`a.hh'],
    ['t:5\nt+.5', '5.5'],
    ['(1 2;3 4) . 1 0', '3'],
    ['x:(1 2;3 4)\nx . 1 0', '3'],
    ['1.5+2.5', '4f'],
  ])
})

describe('xbar on temporal types', () => {
  check([
    ['5 xbar 09:33', '09:30'],
    ['5 xbar 09:30 09:33 09:41', '09:30 09:30 09:40'],
    ['60 xbar 09:33:20', '09:33:00'],
    ['5000 xbar 09:33:23.250', '09:33:20.000'],
    ['7 xbar 2024.03.15', '2024.03.09'],
    ['`date$3 xbar `month$2019.11.19', '2019.10.01'],
    ['3 xbar 2019.11m', '2019.10m'],
    ['1000000000 xbar 0D00:00:03.500000000', '0D00:00:03.000000000'],
    ['1000000000 xbar 2024.03.15D10:30:45.123456789', '2024.03.15D10:30:45.000000000'],
    ['1000000000 xbar -0D00:00:03.500000000', '-0D00:00:04.000000000'],
    ['5 xbar 0Nu', '0Nu'],
    ['1000 xbar 0Np', '0Np'],
    ['3 xbar -21', '-21'],
    ['5 xbar `a', "'type"],
    ['2.5 xbar 2024.03.15D10:00:00', "'type"],
  ])
})
