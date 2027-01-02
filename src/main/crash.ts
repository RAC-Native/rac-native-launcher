// How a game ended: what the launcher's own crash panel is shown for.
import type { CrashInfo } from '../shared/types'

/** A close the player asked for (the window's close, Alt+F4, the desktop's log out): not a crash. */
function closedByUser(code: number | null, signal: string | null): boolean {
  return ['SIGTERM', 'SIGINT', 'SIGHUP'].includes(signal ?? '') || code === 129 || code === 130 || code === 143
}

/** The game said it in a window of its own, with the place of its report (rac-engine's docs/crash-reports.md: this line is
 * printed only when that window is shown). Older versions, and a crash without a report, never print it. */
function saidByGame(tail: string[]): boolean {
  return tail.some((l) => l.startsWith('[fatal] the message: '))
}

/** What the panel says of a game that ended with `code` or `signal`, `tail` being the last lines it printed; undefined when
 * there is nothing to say: it was closed, or it has told the player itself. */
export function crashOf(code: number | null, signal: string | null, tail: string[]): CrashInfo | undefined {
  if (closedByUser(code, signal) || (code === 0 && !signal) || (code === null && !signal) || saidByGame(tail)) return undefined
  return { code, signal, tail }
}
