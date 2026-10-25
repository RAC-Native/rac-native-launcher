// The games: their manifests, their state on this machine, and the jobs on them (install, update, start).
import { app } from 'electron'
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { DiscInfo, GameEvent, GameManifest, GameProgress, GameStatus, PlatformCmd, UpdateInfo } from '@shared/types'
import { bootName, readSystemCnf } from './iso'
import { dataDir, defaultInstallDir } from './paths'
import * as store from './store'

const WIN = process.platform === 'win32'

let manifests: GameManifest[] = []
const tasks = new Map<string, { child: ChildProcess; kind: 'install' | 'update' }>()
const running = new Map<string, ChildProcess>()
let emit: (e: GameEvent) => void = () => {}

export function onEvent(fn: (e: GameEvent) => void): void {
  emit = fn
}

function manifestDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'games') : join(app.getAppPath(), 'games')
}

export function loadManifests(): GameManifest[] {
  const dir = manifestDir()
  manifests = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as GameManifest)
    .sort((a, b) => a.order - b.order)
  return manifests
}

export function manifest(id: string): GameManifest {
  const m = manifests.find((g) => g.id === id)
  if (!m) throw new Error(`Unknown game: ${id}`)
  return m
}

function cmdFor(c: PlatformCmd): string[] {
  return WIN ? c.win32 : c.posix
}

function fill(args: string[], vars: Record<string, string>): string[] {
  return args.map((a) => a.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? ''))
}

export function defaultDir(id: string): string {
  const m = manifest(id)
  return defaultInstallDir(m.project ?? m.id)
}

function dirOf(id: string): string | undefined {
  const d = store.gameDir(id)
  return d && existsSync(d) ? d : undefined
}

function hasSources(m: GameManifest, dir: string): boolean {
  return !!m.setup && existsSync(join(dir, WIN ? 'setup.cmd' : 'setup.sh'))
}

async function isoOf(m: GameManifest, dir: string): Promise<string | undefined> {
  if (!m.isoFile) return undefined
  try {
    const first = (await readFile(join(dir, m.isoFile), 'utf8')).split(/\r?\n/)[0].trim()
    return first && existsSync(first) ? first : undefined
  } catch {
    return undefined
  }
}

async function progressOf(m: GameManifest): Promise<GameProgress | undefined> {
  if (!m.project) return undefined
  try {
    return JSON.parse(await readFile(join(dataDir(m.project), 'progress.json'), 'utf8')) as GameProgress
  } catch {
    return undefined
  }
}

export async function status(id: string): Promise<GameStatus> {
  const m = manifest(id)
  const dir = dirOf(id)
  const s: GameStatus = { id, dir, hasSources: false, built: false, running: running.has(id), busy: tasks.get(id)?.kind }
  s.progress = await progressOf(m)
  if (!dir) return s
  s.hasSources = hasSources(m, dir)
  s.built = !!m.exe && existsSync(join(dir, WIN ? m.exe.win32 : m.exe.posix))
  s.iso = await isoOf(m, dir)
  return s
}

/** Tells which game a disc image is, and whether its port supports it. */
export async function checkDisc(path: string): Promise<DiscInfo> {
  let cnf: Record<string, string> | null = null
  try {
    cnf = await readSystemCnf(path)
  } catch (e) {
    return { path, supported: false, message: `The file could not be read (${(e as Error).message}).` }
  }
  if (!cnf) {
    return { path, supported: false, message: 'This is not a plain PS2 disc image. Use an .iso dump (not .chd, .cso or .bin/.cue).' }
  }
  const boot = bootName(cnf)
  const version = cnf.VER
  const g = manifests.find((m) => m.disc?.boot.includes(boot))
  if (!g || !g.disc) return { path, boot, version, supported: false, message: `This disc (${boot || 'unknown'}) is not one of the supported games.` }
  if (g.disc.versions.length && !g.disc.versions.includes(version ?? '')) {
    return { path, boot, version, gameId: g.id, supported: false, message: `${g.fullTitle}, version ${version ?? '?'}: the supported one is v${g.disc.versions.join(', v')}.` }
  }
  return { path, boot, version, gameId: g.id, supported: true, message: `${g.fullTitle} (${boot}${version ? `, v${version}` : ''})` }
}

/** Uses an existing clone (for example one made by hand) as the game's folder. */
export async function locate(id: string, dir: string): Promise<GameStatus> {
  const m = manifest(id)
  if (!hasSources(m, dir)) throw new Error(`${dir} does not look like ${m.project ?? m.title}'s folder (no setup script).`)
  store.setGameDir(id, dir)
  return status(id)
}

// --- jobs: install and update ------------------------------------------------------------------

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g

/** Runs a command for a game's job, turning its output into events (lines, the setup's [n/N] steps, its % lines). */
function runJob(id: string, kind: 'install' | 'update', argv: string[], cwd: string): Promise<number> {
  return new Promise((done) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: { ...process.env, PYTHONUNBUFFERED: '1', GIT_TERMINAL_PROMPT: '0' },
      detached: !WIN,
      windowsHide: true
    })
    tasks.set(id, { child, kind })
    let tail = ''
    const feed = (chunk: Buffer): void => {
      tail += chunk.toString('utf8')
      const parts = tail.split(/\r\n|\n|\r/)
      tail = parts.pop() ?? ''
      for (const raw of parts) {
        const line = raw.replace(ANSI, '')
        if (!line.trim()) continue
        const st = /^\[(\d+)\/(\d+)\]\s+(.*)$/.exec(line.trim())
        const pc = /^\s*(\d{1,3})%\s*$/.exec(line)
        if (st) emit({ gameId: id, type: 'step', n: +st[1], total: +st[2], message: st[3] })
        else if (pc) emit({ gameId: id, type: 'percent', value: +pc[1] })
        else {
          const gp = /(?:Receiving objects|Resolving deltas):\s+(\d+)%/.exec(line)
          if (gp) emit({ gameId: id, type: 'percent', value: +gp[1] })
          emit({ gameId: id, type: 'log', line })
        }
      }
    }
    child.stdout?.on('data', feed)
    child.stderr?.on('data', feed)
    child.on('error', (e) => {
      emit({ gameId: id, type: 'log', line: `Could not run ${argv[0]}: ${e.message}` })
    })
    child.on('close', (code) => {
      if (tail.trim()) emit({ gameId: id, type: 'log', line: tail.replace(ANSI, '') })
      tasks.delete(id)
      done(code ?? 1)
    })
  })
}

function busy(id: string): void {
  if (tasks.has(id)) throw new Error('Something is already running for this game.')
}

export async function install(id: string, iso: string, dirArg?: string): Promise<void> {
  busy(id)
  const m = manifest(id)
  if (m.status !== 'available' || !m.setup || !m.repo) throw new Error(`${m.title} cannot be installed yet.`)
  const dir = resolve(dirArg ?? dirOf(id) ?? defaultDir(id))
  emit({ gameId: id, type: 'start', kind: 'install' })
  void (async () => {
    if (!hasSources(m, dir)) {
      if (existsSync(dir) && readdirSync(dir).length) {
        emit({ gameId: id, type: 'done', ok: false, message: `${dir} is not empty and is not ${m.project}'s folder.` })
        return
      }
      emit({ gameId: id, type: 'step', n: 0, total: 4, message: 'Downloading the sources' })
      const code = await runJob(id, 'install', ['git', 'clone', '--progress', '--branch', m.branch ?? 'main', m.repo!, dir], join(dir, '..'))
      if (code !== 0) {
        emit({ gameId: id, type: 'done', ok: false, message: 'The download failed (is git installed, and are you online?).' })
        return
      }
    }
    store.setGameDir(id, dir)
    const argv = [...cmdFor(m.setup!), ...fill(m.setupArgs ?? [], { iso, dir })]
    const code = await runJob(id, 'install', argv, dir)
    emit({ gameId: id, type: 'done', ok: code === 0, message: code === 0 ? `${m.title} is ready.` : `The setup stopped (exit code ${code}). The log says why.` })
  })()
}

export async function update(id: string): Promise<void> {
  busy(id)
  const m = manifest(id)
  const dir = dirOf(id)
  if (!dir || !m.setup) throw new Error(`${m.title} is not installed.`)
  if (running.has(id)) throw new Error('Close the game first.')
  emit({ gameId: id, type: 'start', kind: 'update' })
  void (async () => {
    const code = await runJob(id, 'update', [...cmdFor(m.setup!), ...(m.updateArgs ?? ['--update'])], dir)
    emit({ gameId: id, type: 'done', ok: code === 0, message: code === 0 ? 'Updated.' : `The update stopped (exit code ${code}). The previous version stays installed.` })
  })()
}

export async function cancel(id: string): Promise<void> {
  const t = tasks.get(id)
  if (!t?.child.pid) return
  if (WIN) spawn('taskkill', ['/pid', String(t.child.pid), '/T', '/F'], { windowsHide: true })
  else {
    try {
      process.kill(-t.child.pid, 'SIGTERM')
    } catch {
      t.child.kill('SIGTERM')
    }
  }
}

function run(cmd: string, args: string[], cwd: string): Promise<{ code: number; out: string }> {
  return new Promise((done) => {
    execFile(cmd, args, { cwd, windowsHide: true, timeout: 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout) => {
      // (err.code is the exit status, or a string such as ENOENT when the command could not run)
      const c = (err as { code?: unknown } | null)?.code
      const code = err ? (typeof c === 'number' ? c : 1) : 0
      done({ code, out: String(stdout) })
    })
  })
}

/** New commits on the game's branch (git clones) and what the setup would redo now. */
export async function checkUpdates(id: string): Promise<UpdateInfo> {
  const m = manifest(id)
  const dir = dirOf(id)
  const info: UpdateInfo = { available: false, commits: [], rebuildDue: [] }
  if (!dir) return info
  if (existsSync(join(dir, '.git'))) {
    const branch = m.branch ?? 'main'
    info.head = (await run('git', ['rev-parse', '--short', 'HEAD'], dir)).out.trim()
    const f = await run('git', ['fetch', '-q', 'origin', branch], dir)
    if (f.code !== 0) info.error = 'Could not reach the repository.'
    const log = await run('git', ['log', '--format=%h%x09%s', `HEAD..origin/${branch}`], dir)
    info.commits = log.out.split('\n').filter(Boolean).map((l) => {
      const [hash, ...rest] = l.split('\t')
      return { hash, subject: rest.join('\t') }
    })
  }
  if (m.check) {
    const [cmd, ...args] = cmdFor(m.check)
    const exe = cmd.includes('/') ? join(dir, cmd) : cmd
    if (!cmd.includes('/') || existsSync(exe)) {
      const r = await run(exe, args, dir)
      if (r.code === 10) info.rebuildDue = r.out.split('\n').map((l) => l.trim()).filter(Boolean)
    }
  }
  info.available = info.commits.length > 0 || info.rebuildDue.length > 0
  return info
}

// --- start the game ----------------------------------------------------------------------------

export async function launch(id: string, onExit: () => void): Promise<void> {
  const m = manifest(id)
  const s = await status(id)
  if (!s.dir || !s.built || !m.exe) throw new Error(`${m.title} is not built yet.`)
  if (running.has(id)) return
  if (tasks.has(id)) throw new Error('Wait for the install or update to finish.')
  const exe = join(s.dir, WIN ? m.exe.win32 : m.exe.posix)
  const args = fill(m.runArgs ?? [], { iso: s.iso ?? '', dir: s.dir })
  if (args.some((a) => a === '')) throw new Error('The disc image was not found. Run the install again with your disc image.')
  const child = spawn(exe, args, { cwd: s.dir, stdio: 'ignore', windowsHide: false })
  running.set(id, child)
  emit({ gameId: id, type: 'running', running: true })
  child.on('error', (e) => {
    running.delete(id)
    emit({ gameId: id, type: 'running', running: false })
    emit({ gameId: id, type: 'log', line: `Could not start the game: ${e.message}` })
    onExit()
  })
  child.on('exit', (code) => {
    running.delete(id)
    emit({ gameId: id, type: 'running', running: false, code })
    onExit()
  })
}

export function savesDir(id: string): string | undefined {
  const m = manifest(id)
  if (!m.saves) return undefined
  if (m.saves.startsWith('data:')) return m.project ? join(dataDir(m.project), m.saves.slice(5)) : undefined
  const dir = dirOf(id)
  return dir ? join(dir, m.saves) : undefined
}

export async function exists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

export function anyRunning(): boolean {
  return running.size > 0 || tasks.size > 0
}
