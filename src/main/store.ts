// The launcher's own state (userData/launcher.json): where each game was installed or located, the preferences, the
// window's place.
import { app } from 'electron'
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import type { Prefs } from '@shared/types'
import { pickLang } from '@shared/i18n'

export interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  maximized: boolean
  fullscreen: boolean
}

interface StoreData {
  /** per game: its folder, and the settings the launcher keeps itself (manifest settings with file "launcher") */
  games: Record<string, { dir?: string; container?: ContainerTool; settings?: Record<string, string>; devPlay?: DevPlay; preview?: boolean }>
  lastGame?: string
  prefs?: Partial<Prefs>
  window?: WindowState
}

let cache: StoreData | null = null

function file(): string {
  return join(app.getPath('userData'), 'launcher.json')
}

export function load(): StoreData {
  if (cache) return cache
  try {
    cache = JSON.parse(readFileSync(file(), 'utf8')) as StoreData
    cache.games ??= {}
  } catch {
    cache = { games: {} }
  }
  return cache
}

export function save(): void {
  const f = file()
  mkdirSync(dirname(f), { recursive: true })
  // (a new file then a rename: a crash while writing never leaves half a file)
  writeFileSync(f + '.tmp', JSON.stringify(load(), null, 2))
  renameSync(f + '.tmp', f)
}

export type ContainerTool = 'distrobox' | 'toolbox'

export function container(id: string): ContainerTool | undefined {
  const tool = load().games[id]?.container
  return tool === 'distrobox' || tool === 'toolbox' ? tool : undefined
}

export function setContainer(id: string, container: ContainerTool): void {
  const d = load()
  d.games[id] = { ...d.games[id], container }
  save()
}

export function gameDir(id: string): string | undefined {
  return load().games[id]?.dir
}

export function setGameDir(id: string, dir: string): void {
  const d = load()
  d.games[id] = { ...d.games[id], dir }
  save()
}

/** A developer's own way to start a game (launcher.json only, never in a manifest): Play runs `command` (the
 * game's folder, if any, as its working folder); `running`, a command that exits with 0 while the game runs, for a
 * `command` that returns at once; `data`, the folder whose progress.json the map reads. */
export interface DevPlay {
  command: string[]
  running?: string[]
  data?: string
}

export function devPlay(id: string): DevPlay | undefined {
  const p = load().games[id]?.devPlay
  const cmd = (x: unknown): boolean => Array.isArray(x) && x.length > 0 && x.every((y) => typeof y === 'string')
  return p && cmd(p.command) && (p.running === undefined || cmd(p.running)) ? p : undefined
}

/** A developer's own: show a game that is not open to players yet (shared/preview.ts). */
export function previews(id: string): boolean | undefined {
  return load().games[id]?.preview
}

export function gameSettings(id: string): Record<string, string> {
  return { ...load().games[id]?.settings }
}

export function setGameSettings(id: string, values: Record<string, string>): void {
  const d = load()
  d.games[id] = { ...d.games[id], settings: { ...d.games[id]?.settings, ...values } }
  save()
}

export function dropGameSettings(id: string, keys: string[]): void {
  const d = load()
  const settings = { ...d.games[id]?.settings }
  for (const k of keys) delete settings[k]
  d.games[id] = { ...d.games[id], settings }
  save()
}

// Steam Deck / SteamOS game mode, Big Picture
export const STEAM_DECK = process.env.SteamDeck === '1'
export const BIG_PICTURE = process.env.SteamGamepadUI === '1' || process.env.SteamTenfoot === '1'

export function defaults(): Prefs {
  return {
    lang: pickLang(app.getPreferredSystemLanguages()),
    fullscreen: STEAM_DECK || BIG_PICTURE,
    onLaunch: 'minimize',
    glyphs: 'auto',
    nintendoConfirmRight: true,
    vibration: true,
    sounds: true,
    sfxVolume: 80,
    ambienceVolume: 60,
    uiScale: 0,
    checkLauncherUpdates: true,
    backupsKept: 10
  }
}

export function prefs(): Prefs {
  return { ...defaults(), ...load().prefs }
}

export function setPrefs(p: Partial<Prefs>): Prefs {
  const d = load()
  d.prefs = { ...d.prefs, ...p }
  save()
  return prefs()
}

export function windowState(): WindowState | undefined {
  return load().window
}

export function setWindowState(w: WindowState): void {
  load().window = w
  save()
}
