// A selected range inside a text box. start === end means "just a cursor, nothing selected".
export type Selection = { start: number; end: number }

// Pure text helper (no React): put `char` where the cursor is, replacing any selected text.
// Returns the new text and where the cursor should sit afterwards (just after the inserted char).
export function insertAtSelection(text: string, selection: Selection, char: string): { text: string; caret: number } {
  // Clamp both ends into 0..text.length so a stale selection can never slice outside the text.
  const start = Math.min(Math.max(selection.start, 0), text.length)
  const end = Math.min(Math.max(selection.end, start), text.length)
  return {
    text: text.slice(0, start) + char + text.slice(end), // keep text before, add the char, keep text after the selection
    caret: start + char.length,
  }
}
