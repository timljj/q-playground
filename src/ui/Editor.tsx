import { useState, type RefObject } from 'react'
import type { Selection } from './textEdit'

type EditorProps = {
  value: string // the script text (the parent owns it: a "controlled" textarea)
  onChange: (value: string) => void
  onRunShortcut: (selection: Selection) => void // Ctrl/Cmd+Enter pressed
  onSelectionChange: (selection: Selection) => void // cursor or selection moved
  textareaRef: RefObject<HTMLTextAreaElement | null> // lets the parent read the cursor and set focus
}

// Both the gutter and the textarea use this so line numbers line up with text lines exactly.
const SHARED_TEXT = 'font-mono text-base leading-6' // text-base = 16px, which stops iOS zooming on focus

// Read the selection straight from the textarea element.
const selectionOf = (el: HTMLTextAreaElement): Selection => ({ start: el.selectionStart, end: el.selectionEnd })

export default function Editor({ value, onChange, onRunShortcut, onSelectionChange, textareaRef }: EditorProps) {
  // How far the textarea is scrolled down; the gutter copies it. useState re-renders when it changes.
  const [scrollTop, setScrollTop] = useState(0)
  // One number per line; split('\n') on text ending in a newline yields a final empty line, which is right.
  const lineCount = value.split('\n').length

  return (
    <div className="flex h-full min-h-0 bg-white">
      {/* aria-hidden: the numbers are decoration for screen readers. overflow-hidden: only the textarea scrolls. */}
      <div
        data-testid="gutter"
        aria-hidden="true"
        className="w-12 shrink-0 overflow-hidden border-r border-slate-300 bg-slate-100 py-2 text-right text-slate-500 select-none"
      >
        {/* translateY moves the numbers up by the textarea's scroll distance. */}
        <div
          data-testid="gutter-numbers"
          className={`pr-2 ${SHARED_TEXT}`}
          style={{ transform: `translateY(-${scrollTop}px)` }}
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
      </div>
      <textarea
        ref={textareaRef}
        aria-label="q script"
        value={value}
        // wrap="off" keeps one text line per visual line so the gutter numbers stay aligned.
        wrap="off"
        // These four stop iOS from capitalising, "fixing", completing or underlining q code.
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        className={`min-w-0 flex-1 resize-none overflow-auto bg-white px-2 py-2 text-slate-900 outline-none ${SHARED_TEXT}`}
        onChange={(e) => {
          onChange(e.target.value)
          onSelectionChange(selectionOf(e.target)) // typing moves the cursor and clears any selection
        }}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        onKeyDown={(e) => {
          // Ctrl+Enter (Windows/Linux) or Cmd+Enter (Mac/iPad keyboards) runs the code.
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault() // stop the browser inserting a newline
            onRunShortcut(selectionOf(e.currentTarget))
          }
        }}
        // iOS blurs the textarea when a button is tapped, so remember the selection whenever it may have changed.
        onSelect={(e) => onSelectionChange(selectionOf(e.currentTarget))}
        onKeyUp={(e) => onSelectionChange(selectionOf(e.currentTarget))}
        onPointerUp={(e) => onSelectionChange(selectionOf(e.currentTarget))}
      />
    </div>
  )
}
