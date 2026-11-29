import { format, isKeyed, isTable, type QValue } from '../q'
import TableView from './TableView'

// Chooses how to display a value: tables get an HTML table, everything else is q text in a <pre>.
export default function ValueView({ value }: { value: QValue }) {
  if (isTable(value) || isKeyed(value)) return <TableView value={value} />
  // <pre> keeps the interpreter's spacing and line breaks; overflow-x-auto scrolls long lines inside the box.
  return <pre className="overflow-x-auto font-mono text-base whitespace-pre">{format(value)}</pre>
}
