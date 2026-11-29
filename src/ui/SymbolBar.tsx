// The q symbols that are awkward to find on the iPad keyboard.
const SYMBOLS = ['`', ';', ':', '[', ']', '{', '}', '(', ')', '/', '\\', '!', '#', '%', '~', "'", '"', '|', '_']

// A row of tap-to-insert buttons. The parent decides what "insert" means via onInsert.
export default function SymbolBar({ onInsert }: { onInsert: (char: string) => void }) {
  return (
    // overflow-x-auto: if the row is wider than the screen it scrolls inside itself, not the page.
    <div className="flex gap-1 overflow-x-auto border-b border-slate-300 bg-slate-100 p-1" aria-label="q symbols" role="toolbar">
      {SYMBOLS.map((char) => (
        <button
          key={char}
          type="button"
          // min-h-11 / min-w-11 = 44px, Apple's minimum comfortable tap size.
          className="min-h-11 min-w-11 shrink-0 rounded bg-white font-mono text-lg shadow-sm ring-1 ring-slate-300 active:bg-slate-200"
          // Stopping the default mousedown action stops the button from taking focus,
          // so the editor keeps its cursor and the on-screen keyboard stays open.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(char)}
        >
          {char}
        </button>
      ))}
    </div>
  )
}
