// The games: their manifests, their state on this machine, and the jobs on them (install, update, start).
import { app } from 'electron'
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import type { ActionDef, DiscInfo, GameEvent, GameManifest, GameProgress, GameStatus, PlatformCmd, UpdateInfo } from '@shared/types'
import { bootName, readSystemCnf } from './iso'
import { dataDir, defaultInstallDir } from './paths'
import * as backups from './backups'
import { cmdArgs, isCmd } from './cmdline'
import { answerContainer, BuildContainer, cancelInside, containerEnv, type JobOptions } from './container'
import { crashOf } from './crash'
import { RunLog } from './diag'
import { tr } from './lang'
import { fetchBranch, hasSubmodules, isClone, moveBack, moveTo, place, SUBMODULES, type Place } from './repo'
import { branchOf, followsReleases, isLine, isOwnBranch, lineOf, migrateRetired, settingArgs, settingVars, writeSettings } from './settings'
import { badFolderChar } from '@shared/folder'
import { asksPreview, asPlayersSee } from '@shared/preview'
import { isAddress, knownAction, settingText } from '@shared/settings'
import * as store from './store'
import { zipEntries } from './zip'

const WIN = process.platform === 'win32'

/** The environment of the setups and git. An app opened from the Finder gets only /usr/bin:/bin:/usr/sbin:/sbin, without
 * Homebrew's folders, where the ports' setups find cmake, glslc and spirv-cross. The programs' messages are in English
 * (LANGUAGE, read by gettext): git's progress is read below, and the logs end up in bug reports. */
function jobEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, PYTHONUNBUFFERED: '1', GIT_TERMINAL_PROMPT: '0', LANGUAGE: 'en' }
  if (process.platform === 'darwin') {
    const have = (env.PATH ?? '').split(':').filter(Boolean)
    const add = ['/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin'].filter((p) => !have.includes(p))
    env.PATH = [...add, ...have].join(':')
  }
  return env
}

let manifests: GameManifest[] = []
type JobKind = 'install' | 'update'
/** The games being installed or updated, from the job's start to its end, and the command each one runs now, if any. */
const jobs = new Map<string, JobKind>()
const tasks = new Map<string, ChildProcess>()
/** The command a game's setup last asked for, to install the packages it misses. */
const packages = new Map<string, string>()
const running = new Map<string, ChildProcess>()
let emit: (e: GameEvent) => void = () => {}
/** the games whose job the player stopped: its end says so, whichever step it was on (not "check your connection") */
const cancelled = new Set<string>()

export function onEvent(fn: (e: GameEvent) => void): void {
  emit = (e) => {
    if (e.type === 'start') cancelled.delete(e.gameId)
    if (e.type === 'done' && cancelled.delete(e.gameId) && !e.ok) e = { ...e, message: tr('job.cancelled') }
    fn(e)
  }
}

function manifestDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'games') : join(app.getAppPath(), 'games')
}

const here = (d: { platforms?: string[] }): boolean => !d.platforms || d.platforms.includes(process.platform)

export function loadManifests(): GameManifest[] {
  const dir = manifestDir()
  manifests = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as GameManifest)
    .map((m) => (m.preview && !asksPreview(m.id, process.env.LAUNCHER_PREVIEW, store.previews(m.id)) && !store.devPlay(m.id) ? asPlayersSee(m) : m))
    .map((m) => ({ ...m, settings: m.settings?.filter(here).map((d) => (d.more ? { ...d, more: d.more.filter(here) } : d)) }))
    // (a port that does not run on this system: shown, not installable; a developer's own way to start it still counts)
    .map((m) => (m.platforms && !m.platforms.includes(process.platform) && !store.devPlay(m.id) ? { ...m, status: 'planned' as const, unsupported: true } : m))
    .sort((a, b) => a.order - b.order)
  return manifests
}

export function manifest(id: string): GameManifest {
  const m = manifests.find((g) => g.id === id)
  if (!m) throw new Error(tr('err.unknownGame', { id }))
  return m
}

function cmdFor(c: PlatformCmd): string[] {
  // (Windows: a game's own batch file named as .\setup.cmd, not setup.cmd: with NoDefaultCurrentDirectoryInExePath set,
  // cmd.exe does not look for a bare name in the current folder, and "setup.cmd is not recognized"; #251)
  return WIN ? c.win32.map((a) => (/^[^\\/:]+\.(cmd|bat)$/i.test(a) ? `.\\${a}` : a)) : c.posix
}

function fill(args: string[], vars: Record<string, string>): string[] {
  return args.map((a) => a.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? ''))
}

export function defaultDir(id: string): string {
  const m = manifest(id)
  return defaultInstallDir(m.project ?? m.id)
}

/** Where an install into the folder the player picked goes: that folder when it is empty (or not there yet) or is the
 * game's folder already; otherwise a folder of the game's own inside it (D:\Games: D:\Games\rac1-native), so that a
 * folder with other things in it can be picked. */
export function installDirFor(id: string, picked: string): string {
  const m = manifest(id)
  const dir = resolve(picked)
  if (!existsSync(dir) || !readdirSync(dir).length || hasSources(m, dir)) return dir
  return join(dir, m.project ?? m.id)
}

function dirOf(id: string): string | undefined {
  const d = store.gameDir(id)
  return d && existsSync(d) ? d : undefined
}

function hasSources(m: GameManifest, dir: string): boolean {
  return !!m.setup && existsSync(join(dir, WIN ? 'setup.cmd' : 'setup.sh'))
}

async function isoOf(m: GameManifest, dir: string): Promise<string | undefined> {
  for (const f of [m.isoFile ?? []].flat()) {
    const p = join(dir, f)
    try {
      // (a link the setup made to the image: the image itself, never the link, is passed on)
      if (/\.iso$/i.test(f)) {
        if (existsSync(p)) return realpathSync(p)
        continue
      }
      const first = (await readFile(p, 'utf8')).split(/\r?\n/)[0].trim()
      if (first && existsSync(first)) return first
    } catch {
      /* not there: the next one */
    }
  }
  return undefined
}

async function progressOf(m: GameManifest): Promise<GameProgress | undefined> {
  const data = store.devPlay(m.id)?.data ?? (m.project && dataDir(m.project))
  if (!data) return undefined
  try {
    return JSON.parse(await readFile(join(data, 'progress.json'), 'utf8')) as GameProgress
  } catch {
    return undefined
  }
}

/** The texts of the settings' and actions' `needs` that the sources in `dir` have. */
async function knownBy(m: GameManifest, dir: string): Promise<string[]> {
  const needs = [...(m.settings ?? []).flatMap((d) => [d.needs, ...(d.more ?? []).map((v) => v.needs)]), ...(m.actions ?? []).map((a) => a.needs)].filter((n) => n !== undefined)
  // Check both halves. A new engine checkout alone cannot enable packs in an older game.
  needs.push({ file: 'CMakeLists.txt', text: 'texture_packs' }, { file: 'engine/src/rac/texture_packs/packs.h', text: 'pcsx2@' })
  const files = new Map<string, string>()
  for (const f of new Set(needs.map((n) => n.file))) files.set(f, await readFile(join(dir, f), 'utf8').catch(() => ''))
  return needs.filter((n) => files.get(n.file)?.includes(n.text)).map((n) => n.text)
}

export async function status(id: string): Promise<GameStatus> {
  const m = manifest(id)
  await migrateRetired(m)
  const dir = dirOf(id)
  const s: GameStatus = { id, dir, hasSources: false, built: false, running: running.has(id), busy: jobs.get(id) }
  s.progress = await progressOf(m)
  if (store.devPlay(id)) return { ...s, built: true, devPlay: true, knows: dir ? await knownBy(m, dir) : undefined }
  if (!dir) return s
  s.hasSources = hasSources(m, dir)
  s.built = !!m.exe && existsSync(join(dir, WIN ? m.exe.win32 : m.exe.posix))
  s.iso = await isoOf(m, dir)
  s.knows = await knownBy(m, dir)
  return s
}

/** Tells which game a disc image is, and whether its port supports it. */
export async function checkDisc(path: string): Promise<DiscInfo> {
  let cnf: Record<string, string> | null = null
  try {
    cnf = await readSystemCnf(path)
  } catch (e) {
    return { path, supported: false, message: tr('disc.unreadable', { error: (e as Error).message }) }
  }
  if (!cnf) {
    return { path, supported: false, message: tr('disc.notIso') }
  }
  const boot = bootName(cnf)
  const version = cnf.VER
  const g = manifests.find((m) => m.disc?.boot.includes(boot))
  if (!g || !g.disc) return { path, boot, version, supported: false, message: tr('disc.unknown', { boot: boot || '?' }) }
  if (g.disc.versions.length && !g.disc.versions.includes(version ?? '')) {
    return { path, boot, version, gameId: g.id, supported: false, message: tr('disc.version', { game: g.fullTitle, version: version ?? '?', supported: 'v' + g.disc.versions.join(', v') }) }
  }
  return { path, boot, version, gameId: g.id, supported: true, message: `${g.fullTitle} (${boot}${version ? `, v${version}` : ''})` }
}

/** Uses an existing clone (for example one made by hand) as the game's folder. */
export async function locate(id: string, dir: string): Promise<GameStatus> {
  const m = manifest(id)
  if (!hasSources(m, dir)) throw new Error(tr('err.notFolder', { dir, game: m.project ?? m.title }))
  store.setGameDir(id, dir)
  // (a clone already on a line, or on none: the setting says what the folder holds, so that nothing switches by itself)
  const d = m.settings?.find((x) => x.line)
  if (d?.line && isClone(dir)) {
    const i = d.line.indexOf((await place(run, dir)).branch ?? null)
    await writeSettings(m, { [d.key]: settingText(d, i >= 0 ? i : d.default) })
  }
  return status(id)
}

// --- jobs: install and update ------------------------------------------------------------------

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g

/** How to install git on this system: a command, or its site. */
function howToGetGit(): string {
  if (WIN) return 'https://git-scm.com/download/win'
  if (process.platform === 'darwin') return 'xcode-select --install'
  let ids = ''
  try {
    ids = readFileSync('/etc/os-release', 'utf8').split('\n').filter((l) => /^ID(_LIKE)?=/.test(l)).join(' ')
  } catch { /* no such file: git's own page */ }
  if (/debian|ubuntu/.test(ids)) return 'sudo apt install git'
  if (/fedora|rhel/.test(ids)) return 'sudo dnf install git'
  if (/\barch\b/.test(ids)) return 'sudo pacman -S git'
  return 'https://git-scm.com/download/linux'
}

/** Runs a command for a game's job, turning its output into events (lines, the setup's [n/N] steps, its % lines). */
function runJob(id: string, argv: string[], cwd: string, options: JobOptions = {}): Promise<number> {
  return new Promise((done) => {
    // (stopped by the player between two commands: the next one does not start)
    if (cancelled.has(id)) return done(1)
    const cmd = isCmd(argv[0])
    const child = spawn(argv[0], cmd ? cmdArgs(argv.slice(1)) : argv.slice(1), {
      windowsVerbatimArguments: cmd,
      cwd,
      env: options.env ?? jobEnv(),
      detached: !WIN,
      windowsHide: true
    })
    // (no input: a setup's prompts take their default, and setup.cmd's "pause" after a failure returns at once
    // instead of holding the job until the player cancels it)
    child.stdin?.end()
    tasks.set(id, child)
    packages.delete(id)
    let tail = ''
    const feed = (chunk: Buffer): void => {
      tail += chunk.toString('utf8')
      const parts = tail.split(/\r\n|\n|\r/)
      tail = parts.pop() ?? ''
      for (const raw of parts) {
        const line = raw.replace(ANSI, '')
        if (!line.trim()) continue
        options.line?.(line)
        if (options.line && /^@(container|step) /.test(line)) continue // setup prints [n/N] too
        const st = /^\[(\d+)\/(\d+)\]\s+(.*)$/.exec(line.trim())
        const pc = (options.line && /^@progress (\d+)$/.exec(line)) || /^\s*(\d{1,3})%\s*$/.exec(line)
        if (st) emit({ gameId: id, type: 'step', n: +st[1], total: +st[2], message: st[3] })
        else if (pc) emit({ gameId: id, type: 'percent', value: +pc[1] })
        else {
          const gp = /(?:Receiving objects|Resolving deltas):\s+(\d+)%/.exec(line)
          const counted = /^remote: \w+ objects:\s+(\d+)%/.exec(line)
          if (gp) emit({ gameId: id, type: 'percent', value: +gp[1] })
          // (the setup's own words for the packages it misses: "sudo apt install cmake ...")
          if (/^\s*sudo (apt|dnf|pacman) /.test(line)) packages.set(id, line.trim())
          // (git prints a progress line for each percent: the log keeps the last one)
          const progress = gp ?? counted
          if (!progress || +progress[1] === 100) emit({ gameId: id, type: 'log', line })
        }
      }
    }
    child.stdout?.on('data', feed)
    child.stderr?.on('data', feed)
    child.on('error', (e) => {
      emit({ gameId: id, type: 'log', line: tr('err.couldNotRun', { cmd: argv[0], error: e.message }) })
    })
    child.on('close', (code) => {
      if (tail.trim()) {
        const line = tail.replace(ANSI, '')
        options.line?.(line)
        emit({ gameId: id, type: 'log', line })
      }
      tasks.delete(id)
      done(code ?? 1)
    })
  })
}

export { answerContainer }

function buildFor(m: GameManifest, dir: string): BuildContainer {
  const env = jobEnv()
  return new BuildContainer(m, dir, {
    env, emit, putBack,
    run: (cmd, args, cwd) => run(cmd, args, cwd, 60_000, undefined, containerEnv(env)),
    job: (args, options) => runJob(m.id, args, dir, options),
    cancelled: () => cancelled.has(m.id)
  })
}

/** Why a job's setup stopped: the packages it misses with the command for them, else its exit code. */
function stopped(id: string, key: 'job.setupStopped' | 'job.updateStopped', code: number): string {
  // The host's package instructions don't apply inside a container.
  const cmd = process.platform === 'linux' && store.container(id) ? undefined : packages.get(id)
  return cmd ? tr('job.needPackages', { cmd }) : tr(key, { code })
}

function busy(id: string): void {
  if (jobs.has(id)) throw new Error(tr('err.busy'))
}

/** Runs a game's install or update in the background. `body` tells its own end ('done'); one it did not foresee (a drive
 * that is not there, a folder that cannot be written) is told here: the interface never waits for a job that is gone. */
function startJob(id: string, kind: JobKind, body: () => Promise<void>): void {
  jobs.set(id, kind)
  emit({ gameId: id, type: 'start', kind })
  void body()
    .catch((e: Error) => emit({ gameId: id, type: 'done', ok: false, message: e.message }))
    .finally(() => jobs.delete(id))
}

/** The submodules (engine/, the shared engine) at the commits the checkout pins; true when there is nothing to do. The
 * ports' setups do it too: done here first, its download shows as a step of its own and its failure as what it is. */
async function syncSubmodules(id: string, dir: string): Promise<boolean> {
  if (!isClone(dir) || !hasSubmodules(dir)) return true
  emit({ gameId: id, type: 'step', n: 0, total: 4, message: tr('job.engine') })
  return (await runJob(id, SUBMODULES, dir)) === 0
}

/** Moves the clone to origin's newest `branch`; undefined (and the job's end told) when it could not. */
async function moveClone(id: string, dir: string, branch: string): Promise<Place | undefined> {
  emit({ gameId: id, type: 'step', n: 0, total: 4, message: tr('job.downloading') })
  // (a download as long as a slow connection takes)
  // (and one the player can stop; the checkout after it takes a moment and is never cut in half)
  const r = await moveTo((c, a, d) => run(c, a, d, LONG, a[0] === 'fetch' ? id : undefined), dir, branch)
  if (r.ok) {
    const now = await place(run, dir)
    emit({ gameId: id, type: 'log', line: `${r.from.branch ?? 'HEAD'} ${r.from.commit.slice(0, 8)} -> ${branch} ${now.commit.slice(0, 8)}` })
    return r.from
  }
  const why = { offline: 'job.downloadFailed', changes: 'job.localChanges', commits: 'job.localCommits', checkout: 'job.switchFailed' } as const
  emit({ gameId: id, type: 'done', ok: false, message: tr(why[r.why], { dir, branch }) })
  return undefined
}

/** The sources and their engine as they were before a move. */
async function putBack(id: string, dir: string, from: Place): Promise<void> {
  const back = await moveBack(run, dir, from)
  if (back && hasSubmodules(dir)) await run('git', SUBMODULES.slice(1), dir, LONG)
  emit({ gameId: id, type: 'log', line: tr(back ? 'job.putBack' : 'job.putBackFailed', { commit: from.commit.slice(0, 8) }) })
}

/** The setup's arguments for a folder already set up: without a known disc image its option is left out, and the setup
 * finds the one it set up before. */
function setupArgsFor(m: GameManifest, iso: string | undefined, vars: Record<string, string>): string[] {
  return fill(iso ? m.setupArgs ?? [] : withoutOption(m.setupArgs ?? [], '{iso}'), vars)
}

/** An update on a line (a branch the port's own update does not follow): the branch's newest commit, its engine, then the
 * setup. When that fails, the previous sources, engine and program are put back, as the port's own update does. */
async function updateLine(id: string, m: GameManifest, dir: string, line: string, build: BuildContainer): Promise<void> {
  const iso = await isoOf(m, dir)
  const code = await build.protect(async () => {
    if (!(await moveClone(id, dir, line))) return
    if (!(await syncSubmodules(id, dir))) throw new Error(tr('job.engineFailed'))
    const argv = [...cmdFor(m.setup!), ...setupArgsFor(m, iso, { iso: iso ?? '', dir }), ...(await settingArgs(m, 'setup'))]
    return build.setup(argv)
  }, true)
  if (code === undefined) return
  emit({ gameId: id, type: 'done', ok: code === 0, message: code === 0 ? tr('job.updated') : stopped(id, 'job.updateStopped', code) })
}

export async function install(id: string, iso: string, dirArg?: string): Promise<void> {
  if (store.devPlay(id)) throw new Error(tr('err.devPlay', { game: manifest(id).title }))
  busy(id)
  const m = manifest(id)
  if (m.status !== 'available' || !m.setup || !m.repo) throw new Error(tr('err.notInstallable', { game: m.title }))
  const dir = dirArg ? installDirFor(id, dirArg) : resolve(dirOf(id) ?? defaultDir(id))
  const char = WIN && !hasSources(m, dir) && badFolderChar(dir)
  if (char) throw new Error(tr('err.badFolder', { dir, char }))
  startJob(id, 'install', async () => {
    await safeBackup(id, 'install')
    const line = await lineOf(m)
    const there = hasSources(m, dir)
    if (!there) {
      if (existsSync(dir) && readdirSync(dir).length) {
        emit({ gameId: id, type: 'done', ok: false, message: tr('err.notEmpty', { dir, game: m.project ?? m.title }) })
        return
      }
      emit({ gameId: id, type: 'step', n: 0, total: 4, message: tr('job.downloading') })
      if ((await run('git', ['--version'], homedir())).code !== 0) {
        emit({ gameId: id, type: 'done', ok: false, message: tr('job.noGit', { how: howToGetGit() }) })
        return
      }
      // (the first game's install: ~/RAC-Native is not there yet, and nothing can run in a folder that does not exist)
      await mkdir(join(dir, '..'), { recursive: true })
      const code = await runJob(id, ['git', 'clone', '--progress', '--branch', await branchOf(m), m.repo!, dir], join(dir, '..'))
      if (code !== 0) {
        // (git, killed, leaves the part it had: with setup.sh already there the next install would take it for the game's
        // folder. Nothing else is in it: it was empty, or not there, before)
        await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined)
        emit({ gameId: id, type: 'done', ok: false, message: tr('job.downloadFailed') })
        return
      }
    }
    const build = buildFor(m, dir)
    await build.prepare()
    store.setGameDir(id, dir)
    const code = await build.protect(async () => {
      // (a folder already there, on another version of the port than the settings ask for: a line, or back to the channels)
      if (there && isClone(dir) && (line || isLine(m, (await place(run, dir)).branch))) {
        if (!(await moveClone(id, dir, await branchOf(m)))) return
      }
      // (the Stable channel: the newest release, as the port's own update would take it; the branch while there is none)
      // (a folder already there on a branch of its owner's is built as it is)
      const at = there && isClone(dir) ? (await place(run, dir)).branch : undefined
      if (at && isOwnBranch(m, at)) emit({ gameId: id, type: 'log', line: `Branch ${at}` })
      else if (await followsReleases(m)) {
        const tag = await latestTag(dir)
        if (tag && (await run('git', ['checkout', '-q', tag], dir)).code === 0) emit({ gameId: id, type: 'log', line: `Release ${tag}` })
      }
      if (!(await syncSubmodules(id, dir))) throw new Error(tr('job.engineFailed'))
      const argv = [...cmdFor(m.setup!), ...fill(m.setupArgs ?? [], { iso, dir }), ...(await settingArgs(m, 'setup'))]
      return build.setup(argv)
    })
    if (code === undefined) return
    emit({ gameId: id, type: 'done', ok: code === 0, message: code === 0 ? tr('job.ready', { game: m.title }) : stopped(id, 'job.setupStopped', code) })
  })
}

export async function update(id: string): Promise<void> {
  busy(id)
  const m = manifest(id)
  if (store.devPlay(id)) throw new Error(tr('err.devPlay', { game: m.title }))
  await migrateRetired(m)
  const dir = dirOf(id)
  if (!dir || !m.setup) throw new Error(tr('err.notInstalled', { game: m.title }))
  if (running.has(id)) throw new Error(tr('err.closeFirst'))
  startJob(id, 'update', async () => {
    await safeBackup(id, 'update')
    const build = buildFor(m, dir)
    await build.prepare()
    let from: Place | undefined
    if (isClone(dir)) {
      const line = await lineOf(m)
      if (line) return updateLine(id, m, dir, line, build)
      // (leaving a line: the channels' branch first, or the port's own update would leave the sources as they are)
      if (isLine(m, (await place(run, dir)).branch)) {
        from = await moveClone(id, dir, await branchOf(m))
        if (!from) return
      }
    }
    const argv = [...cmdFor(m.setup!), ...(m.updateArgs ?? ['--update']), ...(await settingArgs(m, 'update'))]
    let code = 1
    try {
      code = await build.protect(() => build.setup(argv))
    } finally {
      if (code !== 0 && from) await putBack(id, dir, from)
    }
    emit({ gameId: id, type: 'done', ok: code === 0, message: code === 0 ? tr('job.updated') : stopped(id, 'job.updateStopped', code) })
  })
}

export async function cancel(id: string): Promise<void> {
  if (!jobs.has(id)) return
  cancelled.add(id)
  answerContainer(id, false)
  if (await cancelInside(id)) return
  // (between two commands there is nothing to stop: runJob does not start the next one)
  const child = tasks.get(id)
  if (!child?.pid) return
  if (WIN) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
  else {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      child.kill('SIGTERM')
    }
  }
}

const LONG = 15 * 60_000

/** `job`: the game whose job this is a step of, which its Cancel stops. */
function run(cmd: string, args: string[], cwd: string, timeout = 60_000, job?: string, env = jobEnv()): Promise<{ code: number; out: string }> {
  return new Promise((done) => {
    const child = execFile(cmd, args, { cwd, windowsHide: true, timeout, env }, (err, stdout) => {
      // (err.code is the exit status, or a string such as ENOENT when the command could not run)
      const c = (err as { code?: unknown } | null)?.code
      const code = err ? (typeof c === 'number' ? c : 1) : 0
      if (job) tasks.delete(job)
      done({ code, out: String(stdout) })
    })
    if (job) tasks.set(job, child)
  })
}

/** The newest v<x>.<y>.<z> tag of the clone (fetched with --tags), as the ports' setups pick their Stable release. */
async function latestTag(dir: string): Promise<string | undefined> {
  const out = (await run('git', ['tag', '-l', 'v*'], dir)).out
  const tags = out
    .split('\n')
    .map((t) => t.trim())
    .map((t) => ({ t, v: /^v(\d+)\.(\d+)\.(\d+)$/.exec(t)?.slice(1).map(Number) }))
    .filter((x): x is { t: string; v: number[] } => !!x.v)
  tags.sort((a, b) => a.v[0] - b.v[0] || a.v[1] - b.v[1] || a.v[2] - b.v[2])
  return tags.at(-1)?.t
}

/** New commits on the game's branch, or up to its newest release on a Stable channel (git clones), and what the setup
 * would redo now. */
export async function checkUpdates(id: string): Promise<UpdateInfo> {
  const m = manifest(id)
  await migrateRetired(m)
  const dir = dirOf(id)
  const info: UpdateInfo = { available: false, commits: [], rebuildDue: [] }
  if (!dir || store.devPlay(id)) return info
  if (existsSync(join(dir, '.git'))) {
    const branch = await branchOf(m)
    info.head = (await run('git', ['rev-parse', '--short', 'HEAD'], dir)).out.trim()
    if (!(await fetchBranch(run, dir, branch))) info.error = 'Could not reach the repository.'
    const tag = (await followsReleases(m)) && (await latestTag(dir))
    const target = tag || `origin/${branch}`
    // (git describe: "v0.8.3-2-g0e1a7d2" shown as "v0.8.3+2"; a test build's preview tag too: "v0.9.0-preview.1+2")
    const d = (await run('git', ['describe', '--tags', '--match', 'v*'], dir)).out.trim()
    const dm = /^(v[\d.]+(?:-[a-z]+\.\d+)?)(?:-(\d+)-g[0-9a-f]+)?$/.exec(d)
    if (dm) info.version = dm[2] ? `${dm[1]}+${dm[2]}` : dm[1]
    const log = await run('git', ['log', '--format=%h%x09%s', `HEAD..${target}`], dir)
    info.commits = log.out.split('\n').filter(Boolean).map((l) => {
      const [hash, ...rest] = l.split('\t')
      return { hash, subject: rest.join('\t') }
    })
    if (tag && info.commits.length) info.target = tag
    // (another version of the port asked for, which may have nothing newer: from a line back to the last release)
    const line = await lineOf(m)
    const at = (await place(run, dir)).branch
    if (line ? at !== line : isLine(m, at)) info.switchTo = tag || branch
  }
  // RAC1 --check reads shared files, timestamps and Git state. It does not check build dependencies.
  if (m.check) {
    const [cmd, ...args] = cmdFor(m.check)
    const exe = cmd.includes('/') ? join(dir, cmd) : cmd
    if (!cmd.includes('/') || existsSync(exe)) {
      const r = await run(exe, args, dir)
      if (r.code === 10) info.rebuildDue = r.out.split('\n').map((l) => l.trim()).filter(Boolean)
    }
  }
  info.available = !!info.switchTo || info.commits.length > 0 || info.rebuildDue.length > 0
  return info
}

// --- start the game ----------------------------------------------------------------------------

export async function exePath(id: string): Promise<string | undefined> {
  const m = manifest(id)
  const dir = dirOf(id)
  if (!dir || !m.exe) return
  const exe = join(dir, WIN ? m.exe.win32 : m.exe.posix)
  if (process.platform !== 'linux' || !m.container || !existsSync(exe) || store.devPlay(id)) return exe
  busy(id)
  jobs.set(id, 'install')
  try {
    return await buildFor(m, dir).executable(exe)
  } finally {
    jobs.delete(id)
    cancelled.delete(id)
  }
}

/** The game's arguments ({iso} and {dir} filled in; an empty one means the disc image is missing). */
export function runArgs(id: string, s: GameStatus): string[] {
  return fill(manifest(id).runArgs ?? [], { iso: s.iso ?? '', dir: s.dir ?? '' })
}

/** `detach`: the game is its own process group, left running when the launcher quits right after (on Windows always: there
 * any other child is closed with the launcher, and the question before quitting says that the game goes on). */
export async function launch(id: string, onExit: () => void, detach = false): Promise<void> {
  const dev = store.devPlay(id)
  if (dev) return launchDev(id, dev, onExit)
  const m = manifest(id)
  const s = await status(id)
  if (!s.dir || !s.built || !m.exe) throw new Error(tr('err.notBuilt', { game: m.title }))
  if (running.has(id)) return
  if (jobs.has(id)) throw new Error(tr('err.waitJob'))
  const exe = (await exePath(id))!
  const args = runArgs(id, s)
  if (args.some((a) => a === '')) throw new Error(tr('err.noDisc'))
  // (the Settings' own: --debug-tools...; not in a Steam shortcut, which starts the game as it is)
  args.push(...(await settingArgs(m, 'run')))
  // the game's output goes to its log (userData/logs/<id>.log): what a crash report shows
  const log = new RunLog(id)
  const env = process.platform === 'linux' && m.container && store.container(id) ? containerEnv(process.env) : process.env
  const child = spawn(exe, args, { cwd: s.dir, env, stdio: ['ignore', log.fd, log.fd], windowsHide: false, detached: detach || WIN })
  if (detach) child.unref()
  running.set(id, child)
  emit({ gameId: id, type: 'running', running: true })
  let failed = false
  child.on('error', (e) => {
    failed = true
    log.note(`Could not start the game: ${e.message}\n`)
    log.close()
    running.delete(id)
    emit({ gameId: id, type: 'running', running: false, code: -1, crash: { code: -1, signal: null, tail: log.tail(80) } })
    onExit()
  })
  child.on('close', (code, signal) => {
    if (failed) return
    log.close()
    running.delete(id)
    // an exit code other than 0, or a signal (a crash), is reported, unless the game has told the player itself; closing the
    // game's window is code 0, and the signals (or a shell's 128+n codes) that ask a program to close, as a desktop does, are
    // not crashes either
    emit({ gameId: id, type: 'running', running: false, code, crash: crashOf(code, signal, log.tail(80)) })
    onExit()
  })
}

/** A copy of the memory card before an install or update rewrites the game's folder (never stops the job). */
async function safeBackup(id: string, reason: 'install' | 'update'): Promise<void> {
  try {
    const b = await backups.make(id, cardDir(id), reason, false, oldSavesDirs(id))
    if (b) emit({ gameId: id, type: 'log', line: tr('job.backedUp', { files: b.files }) })
  } catch (e) {
    emit({ gameId: id, type: 'log', line: tr('job.backupFailed', { error: (e as Error).message }) })
  }
}

// --- the Settings screen's actions: the setup again with some arguments, or files from a zip -----------------------

/** Runs one of the manifest's actions; `picked` is the file it asked for. A setup run is a job (its events as an
 * install's); a zip's files are copied at once and the message says how many. */
/** Play through the developer's own command (store.ts DevPlay). The command may only start the game and return (a
 * script that hands it to systemd-run does): then `running`, when given, says while the game runs (exit code 0), and
 * the launcher waits for it as for its own game. Only a start command that fails is reported. */
async function launchDev(id: string, dev: store.DevPlay, onExit: () => void): Promise<void> {
  if (running.has(id)) return
  const log = new RunLog(id)
  const [cmd, ...args] = dev.command
  const cwd = dirOf(id) ?? homedir()
  const child = spawn(cmd, args, { cwd, stdio: ['ignore', log.fd, log.fd], detached: true })
  child.unref()
  running.set(id, child)
  emit({ gameId: id, type: 'running', running: true })
  let ended = false
  const end = (code: number | null, why?: string): void => {
    if (ended) return
    ended = true
    if (why) log.note(why)
    log.close()
    running.delete(id)
    const crash = crashOf(code ?? -1, null, log.tail(80))
    emit({ gameId: id, type: 'running', running: false, code, crash })
    onExit()
  }
  // the game, once the command has started it: up to 60 s to appear, then until it is gone
  const follow = async (): Promise<void> => {
    const [rc, ...ra] = dev.running!
    const t0 = Date.now()
    let seen = false
    for (;;) {
      await new Promise((r) => setTimeout(r, 1500))
      const up = (await run(rc, ra, cwd, 10_000)).code === 0
      if (up) seen = true
      else if (seen || Date.now() - t0 > 60_000) return end(0)
    }
  }
  child.on('error', (e) => end(-1, `Could not start ${cmd}: ${e.message}\n`))
  child.on('close', (code) => (code === 0 && dev.running?.length ? void follow() : end(code)))
}

export async function action(id: string, key: string, picked?: string): Promise<string | undefined> {
  busy(id)
  const m = manifest(id)
  const a = m.actions?.find((x) => x.key === key)
  if (!a) throw new Error(tr('err.unknownGame', { id: key }))
  if (running.has(id)) throw new Error(tr('err.closeFirst'))
  const s = await status(id)
  if (!s.dir || !s.hasSources) throw new Error(tr('err.notInstalled', { game: m.title }))
  if (!knownAction(a, s.knows)) throw new Error(m.l10n?.[store.prefs().lang]?.[a.missing ?? ''] ?? a.missing ?? a.label)
  if (a.unzip) return unzipInto(a, s.dir, picked ?? '')
  if (!m.setup) throw new Error(tr('err.notInstalled', { game: m.title }))
  if (a.pick === 'address' && !isAddress(picked ?? '')) throw new Error(tr('err.badAddress', { address: picked ?? '' }))
  const vars = { ...(await settingVars(m)), iso: s.iso ?? '', dir: s.dir, picked: picked ?? '' }
  const own = fill(a.args ?? [], vars)
  const argv = [...cmdFor(m.setup), ...(a.alone ? own.filter(Boolean) : [...setupArgsFor(m, s.iso, vars), ...(await settingArgs(m, 'setup', a.omit)), ...own])]
  const dir = s.dir
  startJob(id, 'install', async () => {
    const build = buildFor(m, dir)
    await build.prepare()
    const code = await build.protect(() => build.setup(argv))
    const text = (s: string): string => m.l10n?.[store.prefs().lang]?.[s] ?? s
    const label = text(a.label)
    const why = a.exits?.[code]
    emit({ gameId: id, type: 'done', ok: code === 0, message: code === 0 ? tr('job.actionDone', { action: label }) : why ? text(why) : tr('job.actionStopped', { action: label, code }) })
  })
  return undefined
}

/** The arguments without the placeholder and the option before it ("--iso {iso}"). */
function withoutOption(args: string[], placeholder: string): string[] {
  const out: string[] = []
  for (const a of args) {
    if (a.includes(placeholder)) {
      if (out.length && out[out.length - 1].startsWith('-')) out.pop()
    } else out.push(a)
  }
  return out
}

/** A zip's files whose names match (wherever they sit in it: nothing can be written outside `into`); a different file
 * already there is kept as <name>.bak first. */
async function unzipInto(a: ActionDef, dir: string, zip: string): Promise<string> {
  const u = a.unzip!
  const re = new RegExp(u.match, 'i')
  const max = u.maxBytes ?? 1 << 20
  const entries = zipEntries(await readFile(zip)).filter((e) => !e.name.endsWith('/'))
  const take = entries.filter((e) => re.test(basename(e.name)) && e.size <= max)
  if (!take.length) throw new Error(tr('act.unzipNone', { file: basename(zip) }))
  const into = join(dir, u.into)
  await mkdir(into, { recursive: true })
  for (const e of take) {
    const dst = join(into, basename(e.name).toLowerCase())
    const bytes = e.read()
    if (existsSync(dst)) {
      if ((await readFile(dst)).equals(bytes)) continue
      await copyFile(dst, dst + '.bak')
    }
    await writeFile(dst, bytes)
  }
  return tr('act.unzipped', { n: take.length, skipped: entries.length - take.length })
}

export function logsDir(id: string): string | undefined {
  const m = manifest(id)
  const dir = dirOf(id)
  return dir && m.logs ? join(dir, m.logs) : undefined
}

function savesPath(m: GameManifest, id: string, p: string): string | undefined {
  if (p.startsWith('data:')) return m.project ? join(dataDir(m.project), p.slice(5)) : undefined
  const dir = dirOf(id)
  return dir ? join(dir, p) : undefined
}

/** The memory card folder: the port's own, or while that is not there an older version's (oldSaves) that is. */
export function savesDir(id: string): string | undefined {
  const m = manifest(id)
  if (!m.saves) return undefined
  const now = savesPath(m, id, m.saves)
  if (now && existsSync(now)) return now
  return oldSavesDirs(id).find((p) => existsSync(p)) ?? now
}

/** The folders older versions of the port kept the memory card in (GameManifest.oldSaves). */
export function oldSavesDirs(id: string): string[] {
  const m = manifest(id)
  return (m.oldSaves ?? []).map((p) => savesPath(m, id, p)).filter((p): p is string => !!p)
}

/** The port's own memory card folder, whether or not it is there yet: where backups go back to. */
export function cardDir(id: string): string | undefined {
  const m = manifest(id)
  return m.saves ? savesPath(m, id, m.saves) : undefined
}

export async function exists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

export function isRunning(id: string): boolean {
  return running.has(id)
}

/** An install or an update is in progress. */
export function anyJob(): boolean {
  return jobs.size > 0
}

export function anyRunning(): boolean {
  return running.size > 0 || anyJob()
}
