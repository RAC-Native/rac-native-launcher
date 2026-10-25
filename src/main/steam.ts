// "Add to Steam": a non-Steam shortcut in every Steam account on this computer (userdata/<id>/config/shortcuts.vdf),
// with its pictures in the library (config/grid). Steam reads that file when it starts and writes it back when it
// closes, so the change is made with Steam closed: the launcher offers to close it, then to start it again.
import { app, shell } from 'electron'
import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { SteamResult } from '@shared/types'
import { parse, shortcutId, write, type VdfMap } from './vdf'
import { tr } from './lang'

const WIN = process.platform === 'win32'

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((done) => {
    execFile(cmd, args, { windowsHide: true, timeout: 10_000 }, (_err, stdout) => done(String(stdout ?? '')))
  })
}

// LAUNCHER_STEAM_ROOT: another Steam folder, to try this out without touching the real Steam (never closed then)
const TEST_ROOT = process.env.LAUNCHER_STEAM_ROOT

async function steamRoot(): Promise<string | undefined> {
  if (TEST_ROOT) return TEST_ROOT
  const home = homedir()
  const tries: string[] = []
  if (WIN) {
    const out = await run('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'])
    const m = /SteamPath\s+REG_SZ\s+(.+)/.exec(out)
    if (m) tries.push(m[1].trim().replace(/\//g, '\\'))
    tries.push('C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam')
  } else if (process.platform === 'darwin') {
    tries.push(join(home, 'Library', 'Application Support', 'Steam'))
  } else {
    tries.push(
      join(home, '.steam', 'steam'),
      join(home, '.local', 'share', 'Steam'),
      join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),
      join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam')
    )
  }
  return tries.find((p) => existsSync(join(p, 'userdata')))
}

function users(root: string): string[] {
  return readdirSync(join(root, 'userdata')).filter((u) => /^\d+$/.test(u) && u !== '0' && existsSync(join(root, 'userdata', u, 'config')))
}

export async function steamRunning(): Promise<boolean> {
  if (TEST_ROOT) return false
  if (WIN) return /steam\.exe/i.test(await run('tasklist', ['/FI', 'IMAGENAME eq steam.exe', '/NH']))
  const name = process.platform === 'darwin' ? 'steam_osx' : 'steam'
  return (await run('pgrep', ['-x', name])).trim().length > 0
}

/** The launcher itself was started by Steam (Game Mode, a shortcut): closing Steam would close it too. */
export function insideSteam(): boolean {
  const e = process.env
  return !!(e.SteamGameId || e.SteamAppId || e.SteamGamepadUI || e.GAMESCOPE_WAYLAND_DISPLAY)
}

async function closeSteam(): Promise<boolean> {
  await shell.openExternal('steam://exit')
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500))
    if (!(await steamRunning())) return true
  }
  return false
}

export interface Shortcut {
  name: string
  exe: string
  startDir: string
  args: string[]
  /** PNG pictures: portrait (600x900), wide (920x430), hero (1920x620), logo, icon */
  art: Partial<Record<'portrait' | 'wide' | 'hero' | 'logo' | 'icon', Buffer>>
}

const quote = (s: string): string => `"${s}"`

function setShortcut(file: VdfMap, sc: Shortcut, gridDir: string): number {
  if (typeof file.shortcuts !== 'object' || file.shortcuts === null) file.shortcuts = {}
  const list = file.shortcuts as VdfMap
  const exe = quote(sc.exe)
  const same = Object.entries(list).find(([, v]) => {
    const m = v as VdfMap
    const n = String(m.AppName ?? m.appname ?? '')
    return n.toLowerCase() === sc.name.toLowerCase() || String(m.Exe ?? m.exe ?? '') === exe
  })
  const key = same ? same[0] : String(Object.keys(list).length ? Math.max(...Object.keys(list).map(Number).filter(Number.isFinite)) + 1 : 0)
  const old = (same?.[1] ?? {}) as VdfMap
  const id = typeof old.appid === 'number' ? old.appid >>> 0 : shortcutId(exe, sc.name)
  const icon = sc.art.icon ? join(gridDir, `${id}_icon.png`) : ''
  list[key] = {
    ...old,
    appid: id | 0,
    AppName: sc.name,
    Exe: exe,
    StartDir: quote(sc.startDir),
    icon,
    ShortcutPath: '',
    LaunchOptions: sc.args.map((a) => (/\s/.test(a) ? quote(a) : a)).join(' '),
    IsHidden: 0,
    AllowDesktopConfig: 1,
    AllowOverlay: 1,
    OpenVR: 0,
    Devkit: 0,
    DevkitGameID: '',
    DevkitOverrideAppID: 0,
    LastPlayTime: typeof old.LastPlayTime === 'number' ? old.LastPlayTime : 0,
    FlatpakAppID: '',
    tags: (old.tags as VdfMap | undefined) ?? {}
  }
  return id
}

export async function add(sc: Shortcut, mode: 'ask' | 'close' | 'anyway'): Promise<SteamResult> {
  const root = await steamRoot()
  if (!root) return { ok: false, message: tr('steam.notFound') }
  const accounts = users(root)
  if (!accounts.length) return { ok: false, message: tr('steam.noUsers') }
  let closed = false
  if (await steamRunning()) {
    if (mode === 'ask') return { ok: false, steamRunning: true, inside: insideSteam(), message: insideSteam() ? tr('steam.runningInside') : tr('steam.running') }
    if (mode === 'close') {
      if (insideSteam()) return { ok: false, message: tr('steam.runningInside') }
      closed = await closeSteam()
      if (!closed) return { ok: false, steamRunning: true, message: tr('steam.wouldNotClose') }
    }
  }
  for (const u of accounts) {
    const cfg = join(root, 'userdata', u, 'config')
    const f = join(cfg, 'shortcuts.vdf')
    let data: VdfMap = { shortcuts: {} }
    if (existsSync(f)) {
      try {
        data = parse(await readFile(f))
      } catch (e) {
        return { ok: false, message: tr('steam.badFile', { file: f, error: (e as Error).message }) }
      }
      // (the file as it was, once: shortcuts.vdf.rac-native.bak)
      if (!existsSync(f + '.rac-native.bak')) await copyFile(f, f + '.rac-native.bak')
    }
    const grid = join(cfg, 'grid')
    await mkdir(grid, { recursive: true })
    const id = setShortcut(data, sc, grid)
    await writeFile(f + '.tmp', write(data))
    await rename(f + '.tmp', f)
    const names: Record<keyof Shortcut['art'], string> = { portrait: `${id}p.png`, wide: `${id}.png`, hero: `${id}_hero.png`, logo: `${id}_logo.png`, icon: `${id}_icon.png` }
    for (const [k, buf] of Object.entries(sc.art) as [keyof Shortcut['art'], Buffer][]) await writeFile(join(grid, names[k]), buf)
  }
  if (closed) void shell.openExternal('steam://open/games')
  return {
    ok: true,
    users: accounts.length,
    message: closed ? tr('steam.addedRestart', { name: sc.name }) : (await steamRunning()) ? tr('steam.addedRunning', { name: sc.name }) : tr('steam.added', { name: sc.name })
  }
}

/** The launcher's own shortcut: the AppImage, the installed app, or (from the sources) electron with the app's folder. */
export function launcherShortcut(): Pick<Shortcut, 'exe' | 'startDir' | 'args'> {
  if (process.env.APPIMAGE) return { exe: process.env.APPIMAGE, startDir: join(process.env.APPIMAGE, '..'), args: [] }
  if (app.isPackaged) return { exe: process.execPath, startDir: join(process.execPath, '..'), args: [] }
  return { exe: process.execPath, startDir: app.getAppPath(), args: [app.getAppPath()] }
}
