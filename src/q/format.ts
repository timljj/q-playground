import { toItems, count, type QAtom, type QTable, type QType, type QValue, type QVector } from './values'
import { floatText, looksWhole } from './display/number'
import { specialText } from './display/special'
import { dateText, minuteText, monthText, secondText, timeText, timespanText, timestampText } from './display/temporal'

const hex = (n: number): string => n.toString(16).padStart(2, '0') // 15 -> "0f"

// ---------- one scalar ----------

// Text for one scalar without any type decoration such as a backtick or a type suffix.
// Nulls and infinities appear as in a vector or table cell (0N, 0W); a lone atom adds its letter (0Nh) itself.
export function plainAtomText(type: QType, value: number | string | bigint, standalone = false): string {
  const special = specialText(type, value, standalone)
  if (special !== undefined) return special
  switch (type) {
    case 'boolean':
      return `${value}b`
    case 'byte':
      return hex(value as number)
    case 'float':
    case 'real':
      return floatText(value as number)
    case 'date':
      return dateText(value as number)
    case 'month':
      return monthText(value as number)
    case 'minute':
      return minuteText(value as number)
    case 'second':
      return secondText(value as number)
    case 'time':
      return timeText(value as number)
    case 'timestamp':
      return timestampText(value as bigint)
    case 'timespan':
      return timespanText(value as bigint)
    default:
      return String(value) // long, short, int, char and symbol print as they are
  }
}

// A float that is a whole number and also prints like one (1e8 prints as 1e+08, so it gets no f).
const isWholeFloat = (text: string, value: number): boolean => Number.isInteger(value) && looksWhole(text)

// The letter that follows a vector or atom of these types: 1h, 1 2 3i, 1.5e.
const SUFFIXES: Partial<Record<QType, string>> = { short: 'h', int: 'i', real: 'e' }

const quote = (chars: string): string =>
  `"${chars.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n').replaceAll('\t', '\\t')}"`

// ---------- atoms and vectors ----------

function formatAtom(a: QAtom): string {
  if (a.type === 'symbol') return `\`${a.value}`
  if (a.type === 'char') return quote(String(a.value))
  const text = plainAtomText(a.type, a.value, true)
  if (a.type === 'byte') return `0x${text}`
  if (a.type === 'float' && isWholeFloat(text, a.value as number)) return `${text}f` // whole floats keep an f so they differ from longs
  if (a.type in SUFFIXES && /^-?[\d.]+(e[+-]\d+)?$/.test(text)) return `${text}${SUFFIXES[a.type]}` // 5h, 7i, 1.5e
  return text // everything else, including nulls such as 0Nh, already shows its type
}

function formatVector(v: QVector): string {
  if (v.items.length === 0) return v.type === 'char' ? '""' : `\`${v.type}$()`
  const body = formatVectorBody(v)
  return v.items.length === 1 ? `,${body}` : body // a single-item vector is shown with a leading comma
}

function formatVectorBody(v: QVector): string {
  const texts = v.items.map((item) => plainAtomText(v.type, item))
  switch (v.type) {
    case 'boolean':
      return `${v.items.join('')}b` // 101b
    case 'byte':
      return `0x${texts.join('')}` // 0x0102
    case 'char':
      return quote(v.items.join(''))
    case 'symbol':
      return v.items.map((s) => `\`${s}`).join('')
    case 'float': {
      // The f goes on only when every item is a whole number or an infinity; a null (0n) keeps it off: 1 2 0n.
      const isWhole = (text: string, i: number): boolean =>
        isWholeFloat(text, v.items[i] as number) || ['0w', '-0w'].includes(text)
      return texts.join(' ') + (texts.every(isWhole) && texts.some((t, i) => isWholeFloat(t, v.items[i] as number)) ? 'f' : '')
    }
    case 'short':
    case 'int':
    case 'real':
      return texts.join(' ') + SUFFIXES[v.type] // the suffix goes once at the end: 1 2 3h
    default:
      return texts.join(' ')
  }
}

// ---------- tables and dicts ----------

// How a value looks inside a table cell or dict row: symbols and strings lose their decoration,
// and numbers lose their type suffix (the table view in the UI uses this too).
export function cellText(v: QValue): string {
  if (v.tag === 'null') return '::' // inside a container :: is shown, unlike on its own
  if (v.tag === 'atom') return plainAtomText(v.type, v.value)
  if (v.tag === 'vector' && v.type === 'char') return v.items.join('')
  return format(v)
}

const padEnd = (text: string, width: number): string => text.padEnd(width, ' ')

// Each column printed as an array of equally wide cells (header first), so
// plain and keyed tables can share the same layout code.
function columnCells(t: QTable): string[][] {
  return t.names.map((name, i) => {
    const cells = toItems(t.cols[i]).map(cellText)
    const width = Math.max(name.length, ...cells.map((c) => c.length))
    return [name, ...cells].map((c) => padEnd(c, width))
  })
}

// Lines of a table: header, rule, then one line per row (columns joined by spaces).
function gridLines(t: QTable): string[] {
  const columns = columnCells(t)
  const rowCount = count(t)
  const line = (rowIndex: number): string => columns.map((c) => c[rowIndex]).join(' ')
  const header = line(0)
  const rule = '-'.repeat(header.length)
  const rows = Array.from({ length: rowCount }, (_, i) => line(i + 1))
  return [header, rule, ...rows]
}

function formatTable(t: QTable): string {
  return gridLines(t).map((l) => l.trimEnd()).join('\n')
}

// Keyed tables show the key columns, a `|`, then the value columns.
function formatKeyed(key: QTable, value: QTable): string {
  const keyLines = gridLines(key)
  const valueLines = gridLines(value)
  return keyLines.map((keyLine, i) => `${keyLine}| ${valueLines[i] ?? ''}`.trimEnd()).join('\n')
}

// A dictionary whose keys are a table (table!list) prints one row per key: the key columns, a `|`, then the value.
function formatTableKeyedDict(keys: QTable, values: QValue): string {
  const keyLines = gridLines(keys) // header, rule, then one line per key row
  const valueTexts = toItems(values).map(cellText)
  const ruleWidth = Math.max(1, ...valueTexts.map((text) => text.length))
  const lines = [
    `${keyLines[0]}|`,
    `${keyLines[1]}| ${'-'.repeat(ruleWidth)}`,
    ...valueTexts.map((text, i) => `${keyLines[i + 2]}| ${text}`),
  ]
  return lines.map((line) => line.trimEnd()).join('\n')
}

function formatDict(keys: QValue, values: QValue): string {
  if (keys.tag === 'table') return formatTableKeyedDict(keys, values)
  const keyTexts = toItems(keys).map(cellText)
  const valueTexts = toItems(values).map(cellText)
  const width = Math.max(0, ...keyTexts.map((k) => k.length))
  return keyTexts.map((k, i) => `${padEnd(k, width)}| ${valueTexts[i]}`).join('\n')
}

// ---------- general lists ----------

const isSymbolVector = (v: QValue): v is QVector => v.tag === 'vector' && v.type === 'symbol'
const isString = (v: QValue): boolean => v.tag === 'vector' && v.type === 'char'

// A list of symbol vectors (such as 2 4#`a`b) prints one row per vector, names without backticks,
// each column padded to its widest name so the rows line up.
function formatSymbolRows(rows: QVector[]): string {
  const columns = Math.max(...rows.map((row) => row.items.length))
  const widths = Array.from({ length: columns }, (_, c) => Math.max(...rows.map((row) => String(row.items[c] ?? '').length)))
  const line = (row: QVector): string => row.items.map((name, c) => String(name).padEnd(widths[c])).join(' ')
  return rows.map((row) => line(row).trimEnd()).join('\n')
}

// One item of a list: a list of strings sits on a single line ("ab" "cd"), anything else prints as it normally does.
function formatListItem(item: QValue): string {
  if (item.tag === 'null') return '::'
  const isRowOfStrings = item.tag === 'list' && item.items.length > 0 && item.items.every(isString)
  return isRowOfStrings ? item.items.map(format).join(' ') : format(item)
}

// A general list prints one item per line. A one-item list starts with a comma, as one-item vectors do (,1 2).
function formatList(items: QValue[]): string {
  if (items.length === 0) return '()'
  if (items.length === 1) return `,${formatListItem(items[0])}`
  if (items.every(isSymbolVector)) return formatSymbolRows(items)
  return items.map(formatListItem).join('\n')
}

// ---------- public entry ----------

// Render any value the way the q console would print it.
export function format(v: QValue): string {
  switch (v.tag) {
    case 'atom':
      return formatAtom(v)
    case 'vector':
      return formatVector(v)
    case 'list':
      return formatList(v.items)
    case 'dict':
      return formatDict(v.keys, v.values)
    case 'table':
      return formatTable(v)
    case 'keyed':
      return formatKeyed(v.key, v.value)
    case 'null':
      return '' // q prints nothing for ::
    case 'lambda':
      return v.source
    case 'builtin':
      return v.name
    case 'derived':
      return `${format(v.fn)}${v.adverb}`
    case 'projection':
      return `${format(v.fn)}[${v.args.map((a) => (a ? format(a) : '')).join(';')}]`
  }
}
