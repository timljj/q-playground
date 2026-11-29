import { presets } from '../presets'

type ToolbarProps = {
  canRunSelection: boolean // false when no text is selected, which disables the Run selection button
  onRun: () => void
  onRunSelection: () => void
  onReset: () => void
  onClear: () => void
  onPreset: (id: string) => void
}

// Shared look for every button; min-h-11 = 44px tall so they are easy to tap.
const BUTTON = 'min-h-11 rounded px-4 font-semibold ring-1 ring-slate-300 disabled:opacity-40'

export default function Toolbar({ canRunSelection, onRun, onRunSelection, onReset, onClear, onPreset }: ToolbarProps) {
  return (
    // flex-wrap lets the controls flow onto a second line on narrow screens instead of overflowing.
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-300 bg-white p-2">
      <button type="button" className={`${BUTTON} bg-blue-700 text-white ring-blue-700`} onClick={onRun}>
        Run
      </button>
      <button
        type="button"
        className={`${BUTTON} bg-white text-slate-900`}
        disabled={!canRunSelection}
        onClick={onRunSelection}
      >
        Run selection
      </button>
      <button type="button" className={`${BUTTON} bg-white text-slate-900`} onClick={onReset}>
        Reset
      </button>
      <button type="button" className={`${BUTTON} bg-white text-slate-900`} onClick={onClear}>
        Clear
      </button>
      {/* A native <select> gets iPad's own picker for free. value="" keeps it showing the placeholder after a pick. */}
      <select
        aria-label="Examples"
        className="min-h-11 rounded bg-white px-2 text-base ring-1 ring-slate-300"
        value=""
        onChange={(e) => e.target.value && onPreset(e.target.value)}
      >
        <option value="">Examples…</option>
        {presets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </div>
  )
}
