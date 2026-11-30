import type { Adverb, QValue } from './values'

// One named column definition, used by q-SQL clauses and table literals
// (`name` is absent for an unnamed expression such as `max price`).
export type ColumnSpec = { name?: string; expr: Node }

// The limit expression of select[n], select[n;>col] or select[>col]: how many rows (absent: all of them),
// and an optional sort column first.
export type RowLimit = { count?: Node; order?: { descending: boolean; column: Node } }

// The syntax tree. Like QValue this is a discriminated union keyed on `kind`.
export type Node =
  | { kind: 'literal'; value: QValue } // 5, `a`b, "text", 1 2 3
  | { kind: 'name'; name: string } // a variable or keyword such as `til`
  | { kind: 'verb'; op: string } // an operator used as a value: +  -  ,
  | { kind: 'adverb'; adverb: Adverb; verb: Node } // derived function: +/  {x+y}\
  | { kind: 'monad'; fn: Node; arg: Node } // verb applied to one argument:  -x  +/x
  | { kind: 'dyad'; fn: Node; left: Node; right: Node } // infix:  a+b  10+/1 2 3
  | { kind: 'apply'; fn: Node; args: (Node | null)[] } // f[1;2], count x, x 0 (null = skipped argument)
  | { kind: 'assign'; name: string; value: Node; global?: boolean; op?: Node } // a:5  a::5  a+:1
  | { kind: 'assignIndex'; name: string; index: (Node | null)[]; value: Node; op?: Node } // a[0]:5  a[0]+:1
  | { kind: 'cond'; args: Node[] } // $[c;t;f] and $[c1;t1;c2;t2;else]: only the chosen branch runs
  | { kind: 'list'; items: Node[] } // (a;b;c)
  | { kind: 'field'; target: Node; field: string } // t.minute: a part of a time or date (see builtins/field.ts)
  | { kind: 'system'; name: string; repeat?: number; arg?: Node } // \t expr, \v, \l file
  | { kind: 'lambda'; params: string[]; body: Node[]; source: string } // {x+y}
  | { kind: 'tableLiteral'; keys: ColumnSpec[]; cols: ColumnSpec[] } // ([k:..] v:..)
  | {
      kind: 'qsql'
      op: 'select' | 'update' | 'exec' | 'delete'
      columns: ColumnSpec[]
      by: ColumnSpec[]
      table: Node
      where: Node[]
      limit?: RowLimit // select[n] or select[n;>col]
    }
