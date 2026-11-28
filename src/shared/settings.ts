// A setting's shown value from its stored text, the same in the main process and the interface.
import type { SettingDef } from './types'

/** The index of the shown value for the stored text (missing or unknown: the default). */
export function settingIndex(d: SettingDef, raw: string | undefined): number {
  if (raw === undefined) return d.default
  if (d.stored) {
    const i = d.stored.indexOf(raw)
    return i >= 0 ? i : d.default
  }
  const n = parseInt(raw, 10) - (d.first ?? 0)
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), d.values.length - 1) : d.default
}

/** The text stored for the shown value at `index`. */
export function settingText(d: SettingDef, index: number): string {
  return d.stored ? d.stored[index] : String(index + (d.first ?? 0))
}
