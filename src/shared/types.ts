// Types shared by the main process, the preload and the interface.
import type { Lang } from './i18n'

/** A planet's look: colours and how strong each surface layer is (0..1). */
export interface PlanetLook {
  id: string
  name: string
  system: string
  /** base, bands, land, detail (canyons), atmosphere, hot (lava / crystals) */
  colors: [string, string, string, string, string, string?]
  layers: Partial<Record<'band' | 'land' | 'canyon' | 'ice' | 'city' | 'cloud' | 'hot', number>>
}

/** One option on the Settings screen: a line of one of the game's settings files, or one the launcher keeps itself. */
export interface SettingDef {
  key: string
  label: string
  page: string
  /** the heading it is under on its page (a console's name on the Consoles page); the rows without one come first */
  group?: string
  help: string
  /** the shown values; the stored value is `first + index`, or `stored[index]` */
  values: string[]
  first?: number
  stored?: string[]
  default: number
  /** where it is kept: one of the manifest's settingsFiles (default "settings.ini"), or "launcher" (the launcher's own) */
  file?: string
  /** the game gives a missing line a meaning of its own ("never chosen", "an older file"): changing another setting of the
   * file does not write this one's default */
  keepMissing?: boolean
  /** other lines written along with it, in the same file (for example a "this was chosen" flag) */
  also?: Record<string, string>
  /** per value: arguments added to the game's start, to the setup (install and the setup's actions), to an update.
   * Only once the value was chosen: a setting never changed adds nothing, so the port keeps its own choice. */
  runArgs?: string[][]
  setupArgs?: string[][]
  updateArgs?: string[][]
  /** per value: the git branch the updates follow (an update channel) */
  branch?: string[]
  /** per value: the updates follow the newest release tag (v<x>.<y>.<z>) instead of the branch's tip, as the port's
   * own setup does on its Stable channel (the branch while there is no release) */
  releases?: boolean[]
  /** per value: a branch the clone is kept on whatever the update channel says, one the port's own update does not
   * follow (the builds with the shared engine): the launcher updates it itself (main/repo.ts); null: the channel's */
  line?: (string | null)[]
  /** per value: the {key} placeholder's text in the actions' arguments */
  vars?: string[]
  /** only on these platforms (process.platform: win32, linux, darwin); left out elsewhere, where it does nothing */
  platforms?: string[]
  /** only when the installed version of the game knows it (`needs`, below); not shown before the game is installed */
  needs?: Needs
  /** the value shown when the file is there without this line (an older version's file: the game reads it so); the
   * default when the file is not there. With keepMissing. */
  missing?: number
  /** values after the others (`before`: before them, in this order; the default stays the same value), each only on its
   * platforms and when the installed version knows it */
  more?: { value: string; stored: string; before?: boolean; platforms?: string[]; needs?: Needs }[]
}

/** What tells that a version of the game knows a setting: this text in this file of its sources. */
export interface Needs {
  file: string
  text: string
}

/** A settings file of the game's: in its config or data folder (paths.ts), "key=value" or "key value" lines. */
export interface SettingsFileDef {
  dir: 'config' | 'data'
  sep: '=' | ' '
  /** lines written with the first setting when the file is not there yet: the game's own defaults of settings the launcher
   * does not show, where a file without them is taken for an older version's */
  fresh?: Record<string, string>
}

/** A button on the Settings screen that runs the setup again with some arguments, or installs files from a zip. */
export interface ActionDef {
  key: string
  label: string
  page: string
  /** the heading it is under on its page (a console's name on the Consoles page); the rows without one come first */
  group?: string
  help: string
  /** what the button says (default "Run") */
  button?: string
  /** asks for a second press first */
  confirm?: boolean
  /** the setup's arguments, after the manifest's setupArgs and the settings' own: {iso}, {dir}, {picked}, a setting's {key} */
  args?: string[]
  /** settings whose setupArgs are left out for this run (the action says it itself) */
  omit?: string[]
  /** the setup gets `args` alone: not the manifest's setupArgs nor the settings' (an argument left empty is left out) */
  alone?: boolean
  /** only when the installed version of the game knows it, as SettingDef.needs */
  needs?: Needs
  /** with `needs`: shown all the same when the installed version does not know it, off, with these words */
  missing?: string
  /** what to say when the setup stops with this exit code, instead of the code */
  exits?: Record<string, string>
  /** what to choose first, given as {picked} (iso: a disc image; zip: an archive; folder: a folder or a drive; address: a
   * console's on the network, `host[:port][/folder]`, written and kept for the next time) */
  pick?: 'iso' | 'zip' | 'folder' | 'address'
  /** instead of the setup: the zip's files whose names match `match` copied into the game folder's `into` */
  unzip?: { into: string; match: string; maxBytes?: number }
}

/** A command, per platform: argv with {iso} / {dir} placeholders. */
export interface PlatformCmd {
  posix: string[]
  win32: string[]
}

/** games/<id>.json: everything the launcher knows about one port. */
export interface GameManifest {
  id: string
  order: number
  title: string
  fullTitle: string
  kicker: string
  accent: string
  /** "available": can be installed; "planned": shown, not installable yet */
  status: 'available' | 'planned'
  /** the port is not open to players yet: shown as "planned", with nothing of how to install it, unless a developer asks for it
   * (shared/preview.ts) */
  preview?: boolean
  /** the systems the port runs on (process.platform: win32, linux, darwin); every one when left out */
  platforms?: string[]
  /** set by the launcher: the port does not run on this system (its status is then "planned") */
  unsupported?: boolean
  /** the port's name: also its folder name and its settings/data folders' name */
  project?: string
  repo?: string
  branch?: string
  /** what an older launcher left behind: lines (SettingDef.line) a clone may still be on, which the next update leaves
   * for the update channel's branch; and launcher settings that are gone, each value turned into others (by key) once */
  retired?: { lines?: string[]; settings?: { key: string; value: string; set: Record<string, string> }[] }
  disc?: { boot: string[]; serial: string; region: string; versions: string[] }
  setup?: PlatformCmd
  container?: { name: string; probe: string[]; launcherEnv: string }
  setupArgs?: string[]
  updateArgs?: string[]
  check?: PlatformCmd
  exe?: { posix: string; win32: string }
  /** the game's arguments, with {iso} */
  runArgs?: string[]
  /** where the setup keeps the disc image (relative to the game's folder): a text file whose first line is its path,
   * or a link to it (.iso); the first that names an existing image is taken */
  isoFile?: string | string[]
  /** the memory card folder (relative to the game's folder) */
  saves?: string
  /** where older versions of the port kept the memory card (the same syntax as saves): backed up and restored with it,
   * and shown when saves is not there yet (a port that moved its card copies it once and leaves the old folder) */
  oldSaves?: string[]
  /** the folder with the setup's and the game's logs (relative to the game's folder) */
  logs?: string
  settings?: SettingDef[]
  /** the settings files the settings name (besides settings.ini in the data folder) */
  settingsFiles?: Record<string, SettingsFileDef>
  /** the folder the Settings folder button opens (default: data) */
  settingsDir?: 'config' | 'data'
  actions?: ActionDef[]
  planets: PlanetLook[]
  coverPlanet: string
  /** the space a fresh install needs, in GB (the sources, the translated code, the build) */
  diskGB?: number
  texturePacks?: TexturePack[]
  /** the manifest's own texts in other languages: English text -> translation */
  l10n?: Partial<Record<Lang, Record<string, string>>>
}

/** What the game writes in its data folder when it saves (progress.json). Every field is optional. */
export interface GameProgress {
  /** the current planet's id (the manifest's planets), its name, its level number */
  planet?: string
  planet_name?: string
  level?: number
  /** the planets reached and their share of the story's, 0-100 (from the game: it knows them all) */
  percent?: number
  visited?: string[]
  slot?: number
  playtime_s?: number
  updated?: string
}

export interface GameStatus {
  id: string
  /** the game's folder, when it was installed or located */
  dir?: string
  /** the folder holds the port's sources (its setup script) */
  hasSources: boolean
  /** the game is built and can be started */
  built: boolean
  iso?: string
  running: boolean
  progress?: GameProgress
  busy?: 'install' | 'update'
  /** started by the developer's own command (store.ts DevPlay): nothing to install or update */
  devPlay?: boolean
  /** the texts of the manifest's `needs` that the installed sources have */
  knows?: string[]
}

export interface UpdateInfo {
  available: boolean
  /** commits on origin not yet here: short hash and subject */
  commits: { hash: string; subject: string }[]
  /** the setup's own check: what it would redo (a rebuild is due) */
  rebuildDue: string[]
  head?: string
  /** HEAD as a release: "v0.8.3", or "v0.8.3+2" with commits after it (none before the first release) */
  version?: string
  /** the release an update goes to (the Stable channel's newest tag), when it is not HEAD's */
  target?: string
  /** the settings ask for another version of the port (SettingDef.line) than the one checked out: where an update goes */
  switchTo?: string
  error?: string
}

export interface DiscInfo {
  path: string
  boot?: string
  version?: string
  /** the manifest the disc belongs to, if any */
  gameId?: string
  supported: boolean
  message: string
}

/** Events from a running install / update. */
export type TaskEvent =
  | { gameId: string; type: 'start'; kind: 'install' | 'update' }
  | { gameId: string; type: 'log'; line: string }
  | { gameId: string; type: 'step'; n: number; total: number; message: string }
  | { gameId: string; type: 'percent'; value: number }
  | { gameId: string; type: 'done'; ok: boolean; message: string }

export type GameEvent =
  | TaskEvent
  | { gameId: string; type: 'container'; title: string; text: string }
  | { gameId: string; type: 'running'; running: boolean; code?: number | null; crash?: CrashInfo }

/** A game that closed with an error: its exit code or signal and the last lines it printed. */
export interface CrashInfo {
  code: number | null
  signal: string | null
  /** the last lines it printed (the whole run is in its log file) */
  tail: string[]
}

/** The launcher's own preferences (userData/launcher.json). */
export interface Prefs {
  lang: Lang
  /** start full screen (on by default on the Steam Deck and in Big Picture) */
  fullscreen: boolean
  /** what the launcher does while a game runs */
  onLaunch: 'minimize' | 'keep' | 'quit'
  /** the button pictures: the controller's own, or one family always */
  glyphs: 'auto' | 'xbox' | 'playstation' | 'nintendo' | 'deck'
  /** Nintendo controllers confirm with A (the right button), as on a Switch */
  nintendoConfirmRight: boolean
  vibration: boolean
  sounds: boolean
  /** 0..100 */
  sfxVolume: number
  ambienceVolume: number
  /** the interface's size: 0 follows the window, else a percentage (90..150) */
  uiScale: number
  /** look for a new launcher version at start */
  checkLauncherUpdates: boolean
  /** memory card copies kept per game */
  backupsKept: number
}

export interface EnvInfo {
  version: string
  platform: string
  packaged: boolean
  steamDeck: boolean
  bigPicture: boolean
  /** the system's languages, best first */
  locales: string[]
}

export interface Backup {
  id: string
  /** ISO date */
  date: string
  reason: 'update' | 'install' | 'manual' | 'restore'
  files: number
  bytes: number
}

export interface DirEntry {
  name: string
  path: string
  dir: boolean
  size?: number
}

export interface DirListing {
  path: string
  parent?: string
  entries: DirEntry[]
  error?: string
}

export interface Place {
  name: string
  path: string
  kind: 'home' | 'downloads' | 'documents' | 'desktop' | 'drive'
}

export interface DiskSpace {
  /** the folder the space was measured on (the target's first existing parent) */
  path: string
  freeGB: number
  neededGB: number
}

export interface SteamResult {
  ok: boolean
  /** Steam was running: the change waits for it to close (or was not made) */
  steamRunning?: boolean
  /** the launcher runs inside Steam (Game Mode): closing Steam would close it too */
  inside?: boolean
  users?: number
  message: string
}

export interface LauncherUpdate {
  current: string
  latest?: string
  available: boolean
  /** the release page */
  url?: string
  /** this build can download and install it by itself (Windows, AppImage) */
  canInstall: boolean
  downloaded?: boolean
  progress?: number
  error?: string
}

/** A texture pack the launcher can install from the file its author offers (games/*.json, "texturePacks"). Nothing of it is in
 * the launcher: for a new link or a new version change this entry; without the entry the offer is gone. */
export interface TexturePack {
  /** its folder's name */
  id: string
  name: string
  author: string
  /** the author's page, opened in the browser: the download is there */
  page: string
  /** the disc it is made for, as PCSX2 names its folder */
  serial: string
  region: string
  /** the download: its name, size in bytes and SHA-256 */
  file: string
  bytes: number
  sha256: string
  /** what is in it: how many textures, and their size in bytes */
  files: number
  unpacked: number
}
export type OfferAction = { kind: 'read' | 'use' | 'remove' } | { kind: 'install'; path: string }
export type OfferError = 'checksum' | 'archive' | 'space' | 'write'
export interface OfferState {
  /** "old": another version of it than the entry's is installed */
  state: 'none' | 'old' | 'busy' | 'installed'
  percent?: number
  /** the installed pack's folder */
  folder?: string
  /** the downloaded file, seen in the downloads folder */
  found?: string
  /** which file that is: another one under the same name has another stamp */
  stamp?: string
  downloads: string
  error?: OfferError
}

export type PackAction = { kind: 'read' | 'enable' | 'disable' | 'remove' } | { kind: 'pick'; path: string }
export interface PackState {
  installed: string
  enabled: boolean
  path?: string
  serial?: string
  owner?: string
  error?: 'missing' | 'name' | 'wrong' | 'zip' | 'empty'
}

export interface LauncherApi {
  pack(id: string, action: PackAction): Promise<PackState>
  offer(id: string, pack: string, action: OfferAction): Promise<OfferState>
  platform: string
  games(): Promise<GameManifest[]>
  status(id: string): Promise<GameStatus>
  defaultDir(id: string): Promise<string>
  /** where an install into the picked folder goes: it, or a folder of the game's own inside it when it has other things */
  installDirFor(id: string, picked: string): Promise<string>
  pickIso(): Promise<DiscInfo | null>
  /** the system's dialog for a disc image or a .zip (the path, or null) */
  pickFile(kind: 'iso' | 'zip' | '7z'): Promise<string | null>
  checkDisc(path: string): Promise<DiscInfo>
  pickFolder(): Promise<string | null>
  locate(id: string, dir: string): Promise<GameStatus>
  install(id: string, iso: string, dir?: string): Promise<void>
  update(id: string): Promise<void>
  answerContainer(id: string, yes: boolean): void
  cancel(id: string): Promise<void>
  checkUpdates(id: string): Promise<UpdateInfo>
  launch(id: string): Promise<void>
  readSettings(id: string): Promise<Record<string, string>>
  writeSettings(id: string, values: Record<string, string>): Promise<void>
  /** runs one of the manifest's actions with the file it asked for: a setup run is a job (its events); a zip's files
   * are copied at once, with a message saying how many */
  action(id: string, key: string, picked?: string): Promise<string | undefined>
  open(id: string, what: 'game' | 'saves' | 'settings' | 'logs'): Promise<string>
  quit(): Promise<void>
  onEvent(cb: (e: GameEvent) => void): () => void

  env(): Promise<EnvInfo>
  prefs(): Promise<Prefs>
  setPrefs(p: Partial<Prefs>): Promise<Prefs>
  toggleFullscreen(): Promise<boolean>
  /** a dropped file's path */
  pathOf(file: File): string

  backups(id: string): Promise<Backup[]>
  backup(id: string): Promise<Backup | null>
  restore(id: string, backupId: string): Promise<void>

  /** id null: the launcher itself. 'ask' stops when Steam is open; 'close' closes it first; 'anyway' writes while it runs */
  addToSteam(id: string | null, mode: 'ask' | 'close' | 'anyway'): Promise<SteamResult>

  listDir(path: string | null, kind: 'iso' | 'folder' | 'zip' | '7z'): Promise<DirListing>
  places(): Promise<Place[]>
  diskSpace(id: string, dir: string): Promise<DiskSpace>

  systemInfo(id?: string): Promise<string>
  copyText(text: string): Promise<void>
  openLog(id: string): Promise<void>
  /** opens a new GitHub issue on the game's repository, filled with the crash's details (in the browser) */
  report(id: string, crash: CrashInfo): Promise<void>

  checkLauncherUpdate(): Promise<LauncherUpdate>
  installLauncherUpdate(): Promise<void>
  onLauncherUpdate(cb: (u: LauncherUpdate) => void): () => void
  /** the preferences changed in the main process (full screen entered from the system) */
  onPrefs(cb: (p: Prefs) => void): () => void
}
