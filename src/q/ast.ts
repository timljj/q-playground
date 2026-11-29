import type { QValue } from './values'

// One named column definition, used by q-SQL clauses and table literals
// (`name` is absent for an unnamed expression such as `max price`).
export type ColumnSpec = { name?: string; expr: Node }

// The syntax tree. Like QValue this is a discriminated union keyed on `kind`.
export type Node =
  | { kind: 'literal'; value: QValue } // 5, `a`b, "text", 1 2 3
  | { kind: 'name'; name: string } // a variable or keyword such as `til`
  | { kind: 'verb'; op: string } // an operator used as a value: +  -  ,
  | { kind: 'adverb'; adverb: '/' | '\\'; verb: Node } // derived function: +/  {x+y}\
  | { kind: 'monad'; fn: Node; arg: Node } // verb applied to one argument:  -x  +/x
  | { kind: 'dyad'; fn: Node; left: Node; right: Node } // infix:  a+b  10+/1 2 3
  | { kind: 'apply'; fn: Node; args: (Node | null)[] } // f[1;2], count x, x 0 (null = skipped argument)
  | { kind: 'assign'; name: string; value: Node } // a:5
  | { kind: 'list'; items: Node[] } // (a;b;c)
  | { kind: 'lambda'; params: string[]; body: Node[]; source: string } // {x+y}
  | { kind: 'tableLiteral'; keys: ColumnSpec[]; cols: ColumnSpec[] } // ([k:..] v:..)
  | {
      kind: 'qsql'
      op: 'select' | 'update' | 'exec'
      columns: ColumnSpec[]
      by: ColumnSpec[]
      table: Node
      where: Node[]
    }
