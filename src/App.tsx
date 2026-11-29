import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createSession, runScript, type RunResult } from './q'
import { presets } from './presets'
import Console from './ui/Console'
import Editor from './ui/Editor'
import SymbolBar from './ui/SymbolBar'
import Toolbar from './ui/Toolbar'
import { loadScript, saveScript } from './ui/storage'
import { insertAtSelection, type Selection } from './ui/textEdit'

const AUTOSAVE_DELAY_MS = 500 // wait this long after the last keystroke before saving
const NO_SELECTION: Selection = { start: 0, end: 0 }

export default function App() {
  // useState keeps a value between renders; changing it re-renders the screen.
  // Passing a function means "work this out once, on the first render only".
  const [text, setText] = useState(() => loadScript() ?? presets[0].code)
  const [results, setResults] = useState<RunResult[]>([])
  const [session, setSession] = useState(createSession) // the q variables that persist between runs
  const [selection, setSelection] = useState<Selection>(NO_SELECTION) // last known selection in the editor

  // Refs hold values that do not trigger a re-render when they change.
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const pendingCaret = useRef<number | null>(null) // where to put the cursor after a symbol insert

  // Autosave: runs after `text` changes; the cleanup cancels the previous timer, so only the last keystroke saves.
  useEffect(() => {
    const timer = setTimeout(() => saveScript(text), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])

  // After a symbol insert has rendered, put focus and the cursor back in the editor.
  // useLayoutEffect runs before the browser paints, so the cursor never visibly jumps.
  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (pendingCaret.current === null || !textarea) return
    textarea.focus()
    textarea.setSelectionRange(pendingCaret.current, pendingCaret.current)
    pendingCaret.current = null
  }, [text])

  // Run some q source in the shared session and append its results to the output.
  const runSource = (source: string) => setResults((old) => [...old, ...runScript(source, session)])

  const runRange = ({ start, end }: Selection) => runSource(start === end ? text : text.slice(start, end))

  const insertSymbol = (char: string) => {
    const textarea = textareaRef.current
    // Use the live cursor if the textarea exists; otherwise fall back to the remembered selection.
    const current = textarea ? { start: textarea.selectionStart, end: textarea.selectionEnd } : selection
    const next = insertAtSelection(text, current, char)
    pendingCaret.current = next.caret
    setText(next.text)
    setSelection({ start: next.caret, end: next.caret })
  }

  const choosePreset = (id: string) => {
    const preset = presets.find((p) => p.id === id)
    if (!preset) return
    setText(preset.code)
    setSelection(NO_SELECTION)
  }

  const reset = () => {
    setSession(createSession()) // brand-new session: sample tables are back, user variables are gone
    setResults([])
  }

  return (
    // h-dvh: exactly the visible screen height; overflow-x-hidden: the page itself never scrolls sideways.
    // The env(safe-area-inset-*) paddings keep content clear of the iPad's rounded corners and home bar.
    <div className="flex h-dvh flex-col overflow-x-hidden bg-slate-50 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-slate-900">
      {/* One column with two equal rows when narrow; two equal columns from the lg (1024px) breakpoint up. */}
      <main className="grid min-h-0 flex-1 grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
        <section aria-label="Editor" className="flex min-h-0 min-w-0 flex-col border-b border-slate-300 lg:border-r lg:border-b-0">
          <Toolbar
            canRunSelection={selection.start !== selection.end}
            onRun={() => runSource(text)}
            onRunSelection={() => runRange(selection)}
            onReset={reset}
            onClear={() => setResults([])}
            onPreset={choosePreset}
          />
          <SymbolBar onInsert={insertSymbol} />
          <div className="min-h-0 flex-1">
            <Editor
              value={text}
              onChange={setText}
              onRunShortcut={runRange}
              onSelectionChange={setSelection}
              textareaRef={textareaRef}
            />
          </div>
        </section>
        <section aria-label="Output" className="min-h-0 min-w-0">
          <Console results={results} />
        </section>
      </main>
    </div>
  )
}
