// Saving the script in the browser's localStorage so it survives reloads.
// Every access is wrapped in try/catch because storage can be missing or blocked
// (private browsing, strict privacy settings, a full disk) and the app must still work.

const KEY = 'q-playground:script'

// The saved script, or null when nothing is saved or storage is unavailable.
export function loadScript(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null // storage unavailable: behave as if nothing was saved
  }
}

// Saves the script; silently does nothing if storage is unavailable.
export function saveScript(text: string): void {
  try {
    window.localStorage.setItem(KEY, text)
  } catch {
    // Nothing to do: losing autosave is better than crashing the app.
  }
}
