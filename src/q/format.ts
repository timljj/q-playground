import { toItems, count, type QAtom, type QTable, type QType, type QValue, type QVector } from './values'

const MS_PER_DAY = 86_400_000
const Q_EPOCH_MS = Date.UTC(2000, 0, 1) // q counts dates from 2000.01.01; Date.UTC gives that moment in ms

const pad2 = (n: number): string => String(n).padStart(2, '0')

// ---------- numbers and temporal values ----------

// q shows floats with 7 significant digits; Number(...) drops trailing zeros again.
function numberText(n: number): string {
  if (Number.isNaN(n)) return '0n'
  if (!Number.isFinite(n)) return n > 0 ? '0w' : '-0w'
  return String(Number(n.toPrecision(7)))
}

function dateText(days: number): string {
  if (Number.isNaN(days)) return '0Nd'
  const iso = new Date(Q_EPOCH_MS + days * MS_PER_DAY).toISOString() // like 2024-01-16T00:00:00.000Z
  return iso.slice(0, 10).replaceAll('-', '.')
}

function timeText(ms: number): string {
  if (Number.isNaN(ms)) return '0Nt'
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor(ms / 60_000) % 60
  const s = Math.floor(ms / 1000) % 60
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${String(ms % 1000).padStart(3, '0')}`
}

function timestampText(ms: number): string {
  if (Number.isNaN(ms)) return '0Np'
  const days = Math.floor(ms / MS_PER_DAY)
  const msOfDay = ms - days * MS_PER_DAY
  // Milliseconds are stored, but q shows nanoseconds, so pad with six zeros.
  return `${dateText(days)}D${timeText(msOfDay)}000000`
}

// Text for one scalar without any type decoration such as a backtick or f suffix.
function plainAtomText(type: QType, value: number | string): string {
  switch (type) {
    case 'long':
      return Number.isNaN(value) ? '0N' : String(value)
    case 'float':
      return numberText(value as number)
    case 'boolean':
      return `${value}b`
    case 'date':
      return dateText(value as number)
    case 'time':
      return timeText(value as number)
    case 'timestamp':
      return timestampText(value as number)
    default:
      return String(value) // char and symbol are already strings
  }
}

const quote = (chars: string): string =>
  `"${chars.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n').replaceAll('\t', '\\t')}"`

// ---------- atoms and vectors ----------

function formatAtom(a: QAtom): string {
  if (a.type === 'symbol') return `\`${a.value}`
  if (a.type === 'char') return quote(String(a.value))
  if (a.type === 'float' && Number.isInteger(a.value)) return `${a.value}f` // whole floats keep an f so they differ from longs
  return plainAtomText(a.type, a.value)
}

function formatVector(v: QVector): string {
  if (v.items.length === 0) return v.type === 'char' ? '""' : `\`${v.type}$()`
  const body = formatVectorBody(v)
  return v.items.length === 1 ? `,${body}` : body // a single-item vector is shown with a leading comma
}

function formatVectorBody(v: QVector): string {
  switch (v.type) {
    case 'boolean':
      return `${v.items.join('')}b` // 101b
    case 'char':
      return quote(v.items.join(''))
    case 'symbol':
      return v.items.map((s) => `\`${s}`).join('')
    case 'float': {
      const allWhole = v.items.every((n) => Number.isInteger(n))
      return v.items.map((n) => numberText(n as number)).join(' ') + (allWhole ? 'f' : '')
    }
    default:
      return v.items.map((item) => plainAtomText(v.type, item)).join(' ')
  }
}

// ---------- tables and dicts ----------

// How a value looks inside a table cell or dict row: symbols and strings lose their decoration.
function cellText(v: QValue): string {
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

function formatDict(keys: QValue, values: QValue): string {
  const keyTexts = toItems(keys).map(cellText)
  const valueTexts = toItems(values).map(cellText)
  const width = Math.max(0, ...keyTexts.map((k) => k.length))
  return keyTexts.map((k, i) => `${padEnd(k, width)}| ${valueTexts[i]}`).join('\n')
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
      // a :: inside a list is shown as :: (on its own, :: prints nothing)
      return v.items.length === 0 ? '()' : v.items.map((item) => (item.tag === 'null' ? '::' : format(item))).join('\n')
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
