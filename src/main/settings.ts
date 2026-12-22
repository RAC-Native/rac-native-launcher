// A port's settings: lines of its own settings files ("key=value" as rac2-native's settings.ini, or "key value" as
// rac1-native's graphics_options.txt), or values the launcher keeps itself (launcher.json). Unknown keys and their order are
// kept as they are.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { GameManifest, SettingDef, SettingsFileDef } from '@shared/types'
import { settingIndex, settingText } from '@shared/settings'
import { configDir, dataDir } from './paths'
import * as store from './store'

const INI: SettingsFileDef = { dir: 'data', sep: '=' }

function fileDef(m: GameManifest, name: string): SettingsFileDef {
  return m.settingsFiles?.[name] ?? INI
}

export function settingsFile(m: GameManifest, name = 'settings.ini'): string {
  const project = m.project ?? m.id
  return join(fileDef(m, name).dir === 'config' ? configDir(project) : dataDir(project), name)
}

/** The folder the Settings folder button opens. */
export function settingsFolder(m: GameManifest): string {
  const project = m.project ?? m.id
  return m.settingsDir === 'config' ? configDir(project) : dataDir(project)
}

function splitLine(line: string, sep: string): [string, string] | null {
  const i = line.indexOf(sep)
  if (i <= 0) return null
  return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
}

async function readFileValues(path: string, sep: string): Promise<Record<string, string>> {
  let text = ''
  try {
    text = await readFile(path, 'utf8')
  } catch {
    return {}
  }
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const kv = splitLine(line, sep)
    if (kv) out[kv[0]] = kv[1]
  }
  return out
}

async function writeFileValues(path: string, sep: string, values: Record<string, string>): Promise<void> {
  let lines: string[] = []
  try {
    lines = (await readFile(path, 'utf8')).split(/\r?\n/)
  } catch {
    /* a new file */
  }
  const left = { ...values }
  lines = lines.map((line) => {
    const kv = splitLine(line, sep)
    if (!kv || !(kv[0] in left)) return line
    const v = left[kv[0]]
    delete left[kv[0]]
    return `${kv[0]}${sep}${v}`
  })
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  for (const [k, v] of Object.entries(left)) lines.push(`${k}${sep}${v}`)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, lines.join('\n') + '\n')
}

const fileOf = (d: SettingDef): string => d.file ?? 'settings.ini'

/** The stored text of every setting that has one, by the setting's key. */
export async function readSettings(m: GameManifest): Promise<Record<string, string>> {
  const defs = m.settings ?? []
  const files = new Map<string, Record<string, string>>()
  for (const name of new Set(defs.map(fileOf))) {
    files.set(name, name === 'launcher' ? store.gameSettings(m.id) : await readFileValues(settingsFile(m, name), fileDef(m, name).sep))
  }
  const out: Record<string, string> = {}
  for (const d of defs) {
    const v = files.get(fileOf(d))?.[d.key]
    if (v !== undefined) out[d.key] = v
  }
  return out
}

/** Writes settings (by their keys), each in its own file, with its `also` lines. */
export async function writeSettings(m: GameManifest, values: Record<string, string>): Promise<void> {
  const byFile = new Map<string, Record<string, string>>()
  for (const [key, v] of Object.entries(values)) {
    const d = m.settings?.find((x) => x.key === key)
    if (!d) continue
    const f = byFile.get(fileOf(d)) ?? {}
    f[key] = v
    Object.assign(f, d.also ?? {})
    byFile.set(fileOf(d), f)
  }
  for (const [name, vals] of byFile) {
    if (name === 'launcher') {
      store.setGameSettings(m.id, vals)
      continue
    }
    // The file's other settings that have no line yet get their default, as the game writes them on its first save: a
    // game reads a missing line as "from an older file" (rac2-native: no graphics line, with the ambient occlusion
    // off, puts the High preset back), so a file with one line could start the game other than the screen shows.
    const path = settingsFile(m, name)
    const sep = fileDef(m, name).sep
    const have = await readFileValues(path, sep)
    for (const d of m.settings ?? []) {
      if (fileOf(d) === name && !(d.key in have) && !(d.key in vals)) vals[d.key] = settingText(d, d.default)
    }
    await writeFileValues(path, sep, vals)
  }
}

/** The arguments the chosen settings add to the game's start, the setup or an update (never-chosen settings add none). */
export async function settingArgs(m: GameManifest, kind: 'run' | 'setup' | 'update', omit: string[] = []): Promise<string[]> {
  const defs = (m.settings ?? []).filter((d) => !omit.includes(d.key))
  if (!defs.some((d) => d[`${kind}Args`])) return []
  const values = await readSettings(m)
  const out: string[] = []
  for (const d of defs) {
    const list = d[`${kind}Args`]
    if (!list || values[d.key] === undefined) continue
    out.push(...(list[settingIndex(d, values[d.key])] ?? []))
  }
  return out
}

/** The {key} placeholders the settings give the actions' arguments. */
export async function settingVars(m: GameManifest): Promise<Record<string, string>> {
  const values = await readSettings(m)
  const out: Record<string, string> = {}
  for (const d of m.settings ?? []) if (d.vars) out[d.key] = d.vars[settingIndex(d, values[d.key])] ?? ''
  return out
}

/** The branch the launcher keeps the clone on (SettingDef.line), undefined when the update channel decides. */
export async function lineOf(m: GameManifest): Promise<string | undefined> {
  const d = m.settings?.find((x) => x.line)
  if (!d?.line) return undefined
  return d.line[settingIndex(d, (await readSettings(m))[d.key])] ?? undefined
}

/** Whether `branch` is one of the game's lines, or one an older launcher kept clones on (GameManifest.retired.lines). */
export function isLine(m: GameManifest, branch: string | undefined): boolean {
  return !!branch && (!!m.settings?.some((d) => d.line?.includes(branch)) || !!m.retired?.lines?.includes(branch))
}

/** Turns the values of settings an older launcher kept (GameManifest.retired.settings) into the settings that replace
 * them, once: the old value is dropped from launcher.json. */
export async function migrateRetired(m: GameManifest): Promise<void> {
  const rules = m.retired?.settings
  if (!rules?.length) return
  const kept = store.gameSettings(m.id)
  const gone = rules.filter((r) => r.key in kept)
  if (!gone.length) return
  for (const r of gone) if (kept[r.key] === r.value) await writeSettings(m, r.set)
  store.dropGameSettings(m.id, gone.map((r) => r.key))
}

/** The git branch the updates follow: the line, else an update channel setting's, else the manifest's. */
export async function branchOf(m: GameManifest): Promise<string> {
  const line = await lineOf(m)
  if (line) return line
  const d = m.settings?.find((x) => x.branch)
  if (d?.branch) {
    const values = await readSettings(m)
    return d.branch[settingIndex(d, values[d.key])] ?? m.branch ?? 'main'
  }
  return m.branch ?? 'main'
}

/** The updates follow the newest release tag (an update channel's Stable), not the branch's tip. */
export async function followsReleases(m: GameManifest): Promise<boolean> {
  if (await lineOf(m)) return false
  const d = m.settings?.find((x) => x.releases)
  if (!d?.releases) return false
  return d.releases[settingIndex(d, (await readSettings(m))[d.key])] ?? false
}
