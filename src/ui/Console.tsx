import { useEffect, useRef } from 'react'
import type { RunResult } from '../q'
import ValueView from './ValueView'

// Shows each result: the source line echoed (muted, prefixed q)), then its output.
export default function Console({ results }: { results: RunResult[] }) {
  // A ref gives direct access to the scrolling <div> so we can move its scroll position.
  const logRef = useRef<HTMLDivElement>(null)

  // useEffect runs after the screen updates; every time `results` changes, jump to the newest line.
  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight // scrolling to the full height puts the bottom in view
  }, [results])

  return (
    // role="log" tells screen readers this is a running output area (its label differs from the "Output" section around it); overflow-y-auto makes it scroll on its own.
    <div ref={logRef} role="log" aria-label="Console log" className="h-full min-h-0 space-y-3 overflow-y-auto p-3">
      {results.length === 0 && <p className="text-slate-500">Run some q to see output here.</p>}
      {results.map((result, i) => (
        <div key={i}>
          {/* whitespace-pre-wrap keeps the line breaks of a multi-line echo */}
          <p className="font-mono text-base break-all whitespace-pre-wrap text-slate-500">{`q) ${result.source}`}</p>
          {result.kind === 'error' && (
            <p data-kind="error" className="font-mono text-base font-semibold text-red-700">
              {result.error}
            </p>
          )}
          {result.kind === 'value' && result.value && <ValueView value={result.value} />}
        </div>
      ))}
    </div>
  )
}
