// Types shared by the main process, the preload and the interface.

/** A planet's look: colours and how strong each surface layer is (0..1). */
export interface PlanetLook {
  id: string
  name: string
  system: string
  /** base, bands, land, detail (canyons), atmosphere, hot (lava / crystals) */
  colors: [string, string, string, string, string, string?]
  layers: Partial<Record<'band' | 'land' | 'canyon' | 'ice' | 'city' | 'cloud' | 'hot', number>>
}

/** One option of the game's settings.ini, shown on the Settings screen. */
export interface SettingDef {
  key: string
  label: string
  page: string
  help: string
  /** the shown values; the stored value is `first + index` */
  values: string[]
  first?: number
  default: number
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
  /** the port's name: also its folder name and its settings/data folders' name */
  project?: string
  repo?: string
  branch?: string
  disc?: { boot: string[]; serial: string; region: string; versions: string[] }
  setup?: PlatformCmd
  setupArgs?: string[]
  updateArgs?: string[]
  check?: PlatformCmd
  exe?: { posix: string; win32: string }
  /** the game's arguments, with {iso} */
  runArgs?: string[]
  /** the file where the setup keeps the disc image's path (relative to the game's folder) */
  isoFile?: string
  /** the memory card folder (relative to the game's folder) */
  saves?: string
  chips: string[]
  settings?: SettingDef[]
  planets: PlanetLook[]
  coverPlanet: string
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
}

export interface UpdateInfo {
  available: boolean
  /** commits on origin not yet here: short hash and subject */
  commits: { hash: string; subject: string }[]
  /** the setup's own check: what it would redo (a rebuild is due) */
  rebuildDue: string[]
  head?: string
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
  | { gameId: string; type: 'running'; running: boolean; code?: number | null }

export interface LauncherApi {
  platform: string
  games(): Promise<GameManifest[]>
  status(id: string): Promise<GameStatus>
  defaultDir(id: string): Promise<string>
  pickIso(): Promise<DiscInfo | null>
  checkDisc(path: string): Promise<DiscInfo>
  pickFolder(): Promise<string | null>
  locate(id: string, dir: string): Promise<GameStatus>
  install(id: string, iso: string, dir?: string): Promise<void>
  update(id: string): Promise<void>
  cancel(id: string): Promise<void>
  checkUpdates(id: string): Promise<UpdateInfo>
  launch(id: string): Promise<void>
  readSettings(id: string): Promise<Record<string, string>>
  writeSettings(id: string, values: Record<string, string>): Promise<void>
  open(id: string, what: 'game' | 'saves' | 'settings'): Promise<string>
  quit(): Promise<void>
  onEvent(cb: (e: GameEvent) => void): () => void
}
