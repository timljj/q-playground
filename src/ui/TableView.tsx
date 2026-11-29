import { format, toItems, type QKeyed, type QTable, type QValue } from '../q'

// Show at most this many rows; a long table would make the page slow and endlessly tall.
const MAX_ROWS = 100

// The text for one table cell: symbols and strings are shown plain, without the ` or "" decoration.
function cellText(item: QValue): string {
  if (item.tag === 'atom' && (item.type === 'symbol' || item.type === 'char')) return String(item.value)
  if (item.tag === 'vector' && item.type === 'char') return item.items.join('') // a string cell
  return format(item) // numbers, dates, times and anything nested use the interpreter's own formatting
}

// A plain table has no key columns; a keyed table splits into key columns and value columns.
function splitColumns(value: QTable | QKeyed) {
  const keyTable = value.tag === 'keyed' ? value.key : null
  const tables = value.tag === 'keyed' ? [value.key, value.value] : [value]
  const columns = tables.flatMap((t) => t.names.map((name, i) => ({ name, cells: toItems(t.cols[i]).map(cellText) })))
  return { columns, keyCount: keyTable ? keyTable.names.length : 0 }
}

// Renders a table or keyed table as an HTML <table> inside its own scrolling box.
export default function TableView({ value }: { value: QTable | QKeyed }) {
  const { columns, keyCount } = splitColumns(value)
  const totalRows = columns[0]?.cells.length ?? 0
  const shownRows = Math.min(totalRows, MAX_ROWS)
  const hiddenRows = totalRows - shownRows

  // The last key column gets a thick right border (and a data attribute) to mark where the keys end.
  const isDivider = (columnIndex: number) => keyCount > 0 && columnIndex === keyCount - 1
  const dividerClass = (columnIndex: number) => (isDivider(columnIndex) ? 'border-r-2 border-slate-500' : '')
  const dividerAttr = (columnIndex: number) => (isDivider(columnIndex) ? { 'data-key-divider': true } : {})

  return (
    // overflow-auto: wide or tall tables scroll inside this box; max-h-80 stops one table filling the whole console.
    <div className="max-h-80 overflow-auto rounded border border-slate-300 bg-white">
      <table className="min-w-full border-collapse font-mono text-base">
        <thead>
          <tr>
            {columns.map((col, c) => (
              // sticky top-0: the header stays visible while the body scrolls under it.
              <th
                key={c}
                scope="col"
                className={`sticky top-0 bg-slate-100 px-3 py-1.5 text-left font-semibold ${dividerClass(c)}`}
                {...dividerAttr(c)}
              >
                {col.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: shownRows }, (_, r) => (
            <tr key={r} className="border-t border-slate-200">
              {columns.map((col, c) => (
                <td key={c} className={`whitespace-nowrap px-3 py-1 ${dividerClass(c)}`} {...dividerAttr(c)}>
                  {col.cells[r]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {hiddenRows > 0 && (
        <p className="sticky left-0 border-t border-slate-200 px-3 py-1.5 text-sm text-slate-600">
          {hiddenRows} more {hiddenRows === 1 ? 'row' : 'rows'}
        </p>
      )}
    </div>
  )
}
