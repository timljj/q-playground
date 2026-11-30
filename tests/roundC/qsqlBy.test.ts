import { describe } from 'vitest'
import { check } from '../roundA/util'

// A small table used by every case: two groups (a and b), two rows each.
const T = 't:([] g:`a`b`a`b; v:1 2 3 4)\n'
const run = (cases: [string, string][]): [string, string][] => cases.map(([src, out]) => [T + src, out])

describe('update with by', () => {
  check(run([
    ['update c:sum v by g from t', 'g v c\n-----\na 1 4\nb 2 6\na 3 4\nb 4 6'],
    ['update c:sums v by g from t', 'g v c\n-----\na 1 1\nb 2 2\na 3 4\nb 4 6'],
    ['update c:count i by g from t', 'g v c\n-----\na 1 2\nb 2 2\na 3 2\nb 4 2'],
    ['update v:v*2 by g from t', 'g v\n---\na 2\nb 4\na 6\nb 8'],
    // rows that fail the where clause keep a null in the new column
    ['update c:sum v by g from t where v>1', 'g v c\n------\na 1 0N\nb 2 6\na 3 3\nb 4 6'],
    ['update c:sum v by g from t where v>10', 'g v c\n------\na 1 0N\nb 2 0N\na 3 0N\nb 4 0N'],
    ['update c:v by h from t', "'h"],
    ['update c:1 2 3 by g from t', "'length"],
    ['count update c:sum v by g from t', '4'],
  ]))
})

describe('exec with by', () => {
  check(run([
    ['exec sum v by g from t', 'a| 4\nb| 6'],
    ['exec v by g from t', 'a| 1 3\nb| 2 4'],
    ['exec sum v by g from t where v>1', 'a| 3\nb| 6'],
    ['count exec sum v by g from t where v>10', '0'],
    ['exec s:sum v by g from t', 'g| s\n-| -\na| 4\nb| 6'],
    ['exec sum v by h from t', "'h"],
  ]))
})

describe('exec with no columns', () => {
  check(run([
    ['exec from t', 'g| b\nv| 4'],
    ['exec from t where v<3', 'g| b\nv| 2'],
    ['(exec from t where v>10)`v', '0N'],
  ]))
})

describe('delete', () => {
  check(run([
    ['delete v from t', 'g\n-\na\nb\na\nb'],
    ['cols delete g,v from t', '`symbol$()'],
    ['delete from t where v>2', 'g v\n---\na 1\nb 2'],
    ['delete from t where g=`a,v>1', 'g v\n---\na 1\nb 2\nb 4'],
    ['count delete from t', '0'],
    ['cols delete from t', '`g`v'],
    ['(delete zz from t)~t', '1b'],
    ['delete v from t\ncount cols t', '2'],
    ['delete from t where v>10\ncount t', '4'],
    // the symbol form changes the variable itself and returns its name
    ['delete v from `t', '`t'],
    ['delete v from `t\ncols t', ',`g'],
    ['delete from `t where v>1\nt', 'g v\n---\na 1'],
    ['delete from 5', "'type"],
    ['delete v from nope', "'nope"],
    ['delete v by g from t', "'parse"],
    ['delete v+1 from t', "'parse"],
    ['delete from `nope', "'nope"],
  ]))
})

describe('delete on a dictionary', () => {
  check([
    ['d:`a`b`c!1 2 3\ndelete b from d', 'a| 1\nc| 3'],
    ['d:`a`b`c!1 2 3\ndelete b from `d\nd', 'a| 1\nc| 3'],
    ['d:`a`b`c!1 2 3\ndelete a,c from d', 'b| 2'],
    ['d:`a`b`c!1 2 3\ndelete from d', "'type"],
  ])
})

describe('the virtual column i', () => {
  check(run([
    ['select i from t', 'x\n-\n0\n1\n2\n3'],
    ['select from t where i in 1 3', 'g v\n---\nb 2\nb 4'],
    // i counts the original rows, not the rows left after an earlier where clause
    ['select from t where v>1,i<3', 'g v\n---\nb 2\na 3'],
    ['select first i by g from t', 'g| x\n-| -\na| 0\nb| 1'],
    ['update j:i from t', 'g v j\n-----\na 1 0\nb 2 1\na 3 2\nb 4 3'],
    ['exec i from t', '0 1 2 3'],
    ['delete from t where i=0', 'g v\n---\nb 2\na 3\nb 4'],
    ['u:([] i:5 6)\nselect i from u', 'i\n-\n5\n6'],
  ]))
})

describe('duplicate column names', () => {
  check(run([
    ['cols select v,v from t', '`v`v1'],
    ['cols select v,v,v from t', '`v`v1`v2'],
    // unconfirmed against real q: an explicit repeated name also gets a numeric suffix
    ['cols select v,v:g from t', '`v`v1'],
    ['select v by v from t', "'dup names for cols/groups v"],
  ]))
})

describe('select with a limit expression', () => {
  check(run([
    ['select[2] from t', 'g v\n---\na 1\nb 2'],
    ['select[-2] from t', 'g v\n---\na 3\nb 4'],
    ['count select[10] from t', '4'],
    ['count select[0] from t', '0'],
    ['select[2] v from t where v>1', 'v\n-\n2\n3'],
    ['select[2;>v] from t', 'g v\n---\nb 4\na 3'],
    ['select[2;<v] from t', 'g v\n---\na 1\nb 2'],
    ['select[1 2] from t', 'g v\n---\nb 2\na 3'],
    ['select[`a] from t', "'type"],
    ['update[2] v:1 from t', "'parse"],
  ]))
})
