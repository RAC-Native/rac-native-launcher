// A setting's shown value from its stored text, the same in the main process and the interface.
import type { ActionDef, SettingDef } from './types'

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

/** Whether the installed game (its status' `knows`) reads PCSX2 texture packs: both the game's sources and its engine's. */
export function readsPacks(knows: string[]): boolean {
  return knows.includes('texture_packs') && knows.includes('pcsx2@')
}

/** The text stored for the shown value at `index`. */
export function settingText(d: SettingDef, index: number): string {
  return d.stored ? d.stored[index] : String(index + (d.first ?? 0))
}

/** The settings to show: those the installed version of the game knows (`knows`: GameStatus.knows), each with the values
 * it knows. */
export function knownSettings(defs: SettingDef[], knows: string[] = []): SettingDef[] {
  const known = (n?: { text: string }): boolean => !n || knows.includes(n.text)
  return defs
    .filter((d) => known(d.needs))
    .map((d) => {
      const more = (d.more ?? []).filter((v) => known(v.needs))
      if (!more.length) return d
      const before = more.filter((v) => v.before)
      const after = more.filter((v) => !v.before)
      return {
        ...d,
        values: [...before.map((v) => v.value), ...d.values, ...after.map((v) => v.value)],
        stored: [...before.map((v) => v.stored), ...(d.stored ?? []), ...after.map((v) => v.stored)],
        default: d.default + before.length,
      }
    })
}

/** Whether the installed version of the game knows an action. */
export function knownAction(a: ActionDef, knows: string[] = []): boolean {
  return !a.needs || knows.includes(a.needs.text)
}

/** The actions to show: those the installed version of the game knows, and those that say why they are off. */
export function knownActions(acts: ActionDef[], knows: string[] = []): ActionDef[] {
  return acts.filter((a) => knownAction(a, knows) || a.missing)
}

const ADDRESS = /^([A-Za-z0-9][A-Za-z0-9.-]*)(?::(\d{1,5}))?(\/[^\0\r\n]*)?$/

/** A console's address as an action takes it: host[:port][/folder] (never something the setup could read as an option). */
export function isAddress(s: string): boolean {
  const m = ADDRESS.exec(s)
  return !!m && (m[2] === undefined || (+m[2] >= 1 && +m[2] <= 65535))
}

/** An address as the player's two fields: what is before and after the port (a folder stays with the host), and the port. */
export function splitAddress(s: string): { host: string; port: string } {
  const m = ADDRESS.exec(s)
  return m ? { host: m[1] + (m[3] ?? ''), port: m[2] ?? '' } : { host: s, port: '' }
}

/** The two fields as one address; a port written with the host is that one. */
export function joinAddress(host: string, port: string): string {
  const m = ADDRESS.exec(host.trim())
  return m && !m[2] && port.trim() ? `${m[1]}:${port.trim()}${m[3] ?? ''}` : host.trim()
}

/** A page's rows in the order they show: by heading (the rows without one first, then the headings by name), a heading's settings
 * before its actions. */
export function grouped(defs: SettingDef[], acts: ActionDef[]): { group: string; defs: SettingDef[]; acts: ActionDef[] }[] {
  const names = [...new Set([...defs, ...acts].map((r) => r.group ?? ''))].sort()
  return names.map((group) => ({ group, defs: defs.filter((d) => (d.group ?? '') === group), acts: acts.filter((a) => (a.group ?? '') === group) }))
}
