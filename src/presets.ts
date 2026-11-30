// Sample scripts offered in the "Examples" menu. Selecting one replaces the editor text.
// In q, a line starting with `/` is a comment.

export type Preset = { id: string; name: string; code: string }

export const presets: Preset[] = [
  {
    id: 'basics',
    name: 'Basics',
    code: `/ q evaluates strictly right to left: there is no operator precedence
2*3+4
(2*3)+4
/ assign with a colon; assignments print nothing
x:10
y:x*2
x+y
/ symbols, strings and dates
\`hello
"a string"
2024.01.15
`,
  },
  {
    id: 'vectors',
    name: 'Vectors',
    code: `/ a vector is a list of one type; arithmetic works on every item at once
v:1 2 3 4 5
v*2
v+v
til 10
sum v
avg v
v>2
where v>2
first v
last v
count v
v in 2 4
`,
  },
  {
    id: 'adverbs',
    name: 'Adverbs',
    code: `/ over (/) folds a list to one value; scan (\\) keeps every step
+/ 1 2 3 4
*/ 1 2 3 4 5
+\\1 2 3 4
/ a seed on the left starts the fold
10+/1 2 3
{x+y}/ 1 2 3
{x*y}\\1 2 3 4
10+\\1 2 3
`,
  },
  {
    id: 'dicts-tables',
    name: 'Dicts & tables',
    code: `/ a dictionary maps keys to values
d:\`a\`b\`c!10 20 30
d
d\`b
/ a table is a list of equal-length columns
t:([] name:\`ann\`bob\`cy; age:30 25 41)
t
select from t where age>26
update older:age+1 from t
`,
  },
  {
    id: 'qsql-trade',
    name: 'q-SQL on trade',
    code: `/ the sample trade table has columns: time, sym, price, size
select from trade where sym=\`AAPL
select sym,price from trade where size>200
select avg price by sym from trade
select n:count price, total:sum size by sym from trade
`,
  },
  {
    id: 'qsql-quote',
    name: 'q-SQL on quote',
    code: `/ the sample quote table has columns: time, sym, bid, ask, bsize, asize
select from quote where sym=\`MSFT
select time,sym,spread:ask-bid from quote where sym=\`GOOG
select hi:max ask, lo:min bid by sym from quote
exec avg bid from quote
`,
  },
  {
    id: 'qsql-more',
    name: 'q-SQL: by, bars & delete',
    code: `/ five-minute bars: time.minute pulls the minute out of a time column
select n:count i, hi:max price by 5 xbar time.minute from trade
/ update with by writes each group's result onto its rows
update avgPrice:avg price by sym from trade
/ exec with by gives a dictionary; the virtual column i is the row number
exec sum size by sym from trade
select first i by sym from trade
/ select[n] limits the rows, with an optional sort column
select[3;>size] from trade
/ delete removes columns, or rows with where
t:([] g:\`a\`b\`a\`b; v:1 2 3 4)
delete v from t
delete from t where v>2
/ with a symbol, delete changes the variable itself
delete from \`t where g=\`b
t
`,
  },
  {
    id: 'keyed-tables',
    name: 'Keyed tables & timing',
    code: `/ the key columns sit left of the | ; a lookup returns the value row as a dictionary
kt:([k:\`a\`b\`c] v:1 2 3; w:10 20 30)
kt\`b
kt[\`a\`c]
/ a missing key gives a row of nulls
kt\`z
first kt
\`v xkey ([] k:\`a\`b; v:1 2)
/ time parts of a value: hh mm ss, or minute second date
t:09:30:15.250
t.hh
t.minute
/ system commands: \\v lists variables, \\a tables, \\t times an expression in ms
\\v
\\a
\\t sum til 100000
`,
  },
]
