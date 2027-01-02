// Linux ports that implement setup.py's --check-system and --container-info protocol.
import { accessSync, constants, existsSync } from 'node:fs'
import { copyFile, mkdtemp, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { GameEvent, GameManifest } from '@shared/types'
import { isClone, place, type Place, type Run } from './repo'
import { tr } from './lang'
import { configDir, dataDir } from './paths'
import * as store from './store'
import type { ContainerTool } from './store'

export interface JobOptions {
  env?: NodeJS.ProcessEnv
  line?: (line: string) => void
}

interface Job {
  run: Run
  putBack: (id: string, dir: string, from: Place) => Promise<void>
  job: (argv: string[], options?: JobOptions) => Promise<number>
  emit: (e: GameEvent) => void
  env: NodeJS.ProcessEnv
  cancelled: () => boolean
}

const questions = new Map<string, (yes: boolean) => void>()

export function answerContainer(id: string, yes: boolean): void {
  questions.get(id)?.(yes)
  questions.delete(id)
}

type Box = { name: string; tool: ContainerTool }

export function containerEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env = { ...base }
  const mount = env.APPDIR
  if (mount) {
    for (const [key, value] of Object.entries(env)) {
      if (value?.includes(mount)) env[key] = value.split(':').filter((p) => !p.includes(mount)).join(':') || undefined
    }
  }
  for (const key of ['APPIMAGE', 'APPIMAGE_EXTRACT_AND_RUN', 'APPDIR', 'ARGV0', 'OWD', 'LD_LIBRARY_PATH', 'LD_PRELOAD', 'PYTHONHOME', 'PYTHONPATH', 'ELECTRON_RUN_AS_NODE']) delete env[key]
  return env
}

function installed(tool: ContainerTool): boolean {
  return containerEnv(process.env).PATH?.split(':').some((dir) => {
    try {
      if (!dir.startsWith('/')) return false
      accessSync(join(dir, tool), constants.X_OK)
      return true
    } catch { return false }
  }) ?? false
}

function enter({ name, tool }: Box): string[] {
  return tool === 'toolbox' ? [tool, 'run', '-c', name] : [tool, 'enter', name, '--']
}

function create({ name, tool }: Box, image: string): string[] {
  if (tool === 'toolbox') return [tool, 'create', '-y', '-i', image, name]
  const nvidia = existsSync('/proc/driver/nvidia/version') ? ['--nvidia'] : []
  return [tool, 'create', '-n', name, '-i', image, '--yes', ...nvidia]
}

const imagePattern = /^[a-zA-Z0-9][a-zA-Z0-9./:_@-]*$/
function packages(text: string): string[] {
  const names = text.trim().split(/\s+/)
  if (names.some((s) => !/^[a-zA-Z0-9][a-zA-Z0-9.+_-]*$/.test(s))) throw new Error(tr('box.invalid'))
  return names
}

async function legacyTool(m: GameManifest, dir: string): Promise<ContainerTool | undefined> {
  const file = join(configDir(m.project ?? m.id), 'launcher.txt')
  const old = await readFile(file, 'utf8').catch(() => '')
  if (old.match(/^game_dir (.+)$/m)?.[1] !== dir && !existsSync(join(dir, 'play-in-container.sh'))) return
  const tool = old.match(/^container (distrobox|toolbox)$/m)?.[1]
  return tool === 'toolbox' || tool === 'distrobox' ? tool : undefined
}

// Explicit even when the tool gives the container a different HOME or filters XDG variables.
function folders(): string[] {
  return ['XDG_DATA_HOME=' + dataDir(''), 'XDG_CONFIG_HOME=' + configDir('')]
}

// Watch the shared directory *inside* the container. Removing it also cancels a slow first
// enter before it can start work. No stale PID to trust, and no second enter racing the first.
// In a non-interactive bash the background child isn't a group leader, so setsid doesn't fork.
const supervise = `
cd "$1" || exit 1
token=$2
shift 2
test -d "$token" || exit 1
setsid -w "$@" &
pid=$!
(
  while test -d "$token"; do sleep 0.2; done
  # The updater waits for the new version's setup. Stop that build, but
  # let its parent restore the previous sources, records and executable.
  if [[ " $* " == *" --update "* ]] && [[ $(ps --ppid "$pid" -o args=) == *"setup.py --no-play"* ]]; then
    for member in $(ps --sid "$pid" -o pid=); do
      if [[ $member != "$pid" ]]; then kill -TERM "$member" 2>/dev/null; fi
    done
  else
    kill -TERM -- "-$pid"
  fi
) &
watch=$!
wait "$pid"
rc=$?
kill "$watch" 2>/dev/null
exit "$rc"`

const active = new Map<string, string>()
export async function cancelInside(id: string): Promise<boolean> {
  const token = active.get(id)
  if (!token) return false
  await rmdir(token).catch((e) => { if (e.code !== 'ENOENT') throw e })
  return true
}

async function inside(id: string, box: Box, dir: string, job: Job, args: string[], line?: JobOptions['line']): Promise<number> {
  const token = await mkdtemp(join(dir, '.launcher-job-'))
  active.set(id, token)
  try {
    return await job.job([...enter(box), 'bash', '-c', supervise, 'launcher', dir, token,
      'env', ...folders(), 'PYTHONUNBUFFERED=1', 'GIT_TERMINAL_PROMPT=0', ...args], { env: containerEnv(job.env), line })
  } finally {
    active.delete(id)
    await rmdir(token).catch(() => {})
  }
}

async function playScript(box: Box, dir: string, exe: string): Promise<void> {
  const path = join(dir, 'play-in-container.sh')
  const quote = (s: string): string => "'" + s.replaceAll("'", "'\\''") + "'"
  const cmd = [...enter(box), 'env', ...folders(), 'sh', '-c', 'cd "$1" && shift && exec "$@"', 'launcher']
  const script = `#!/bin/sh
# Generated by RAC Native Launcher for Play and Steam.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
exec ${cmd.map(quote).join(' ')} "$PWD" ${quote('./' + exe)} "$@"
`
  if (await readFile(path, 'utf8').catch(() => '') !== script) {
    const tmp = path + '.' + randomUUID()
    await writeFile(tmp, script, { mode: 0o755, flag: 'wx' })
    await rename(tmp, path)
  }
}

export class BuildContainer {
  private readonly m: GameManifest
  private readonly dir: string
  private readonly job: Job
  private box?: Box
  private protecting = false
  private immutable = false

  constructor(m: GameManifest, dir: string, job: Job) {
    this.m = m
    this.dir = dir
    this.job = job
  }

  // The port normally rolls back --update itself. A cancelled process group can
  // interrupt that rollback, and plain setup has none. Line switches need the
  // same protection on every platform, before moving the checkout.
  async protect<T extends number | undefined>(work: () => Promise<T>, line = false): Promise<T> {
    if (this.protecting || (!this.box && !this.immutable && !line)) return work()
    const { m, dir, job } = this
    const from = isClone(dir) ? await place(job.run, dir) : undefined
    const exe = join(dir, process.platform === 'win32' ? m.exe!.win32 : m.exe!.posix)
    const kept = exe + '.launcher-bak' + (existsSync(exe + '.launcher-bak') ? '.' + randomUUID() : '')
    const built = existsSync(exe)
    if (built) await copyFile(exe, kept, constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL)
    let ok = false
    this.protecting = true
    try {
      const code = await work()
      ok = code === 0
      return code
    } finally {
      this.protecting = false
      if (built) {
        if (ok) await rm(kept, { force: true })
        else await rename(kept, exe)
      }
      if (!ok && from?.commit) {
        const now = await place(job.run, dir)
        if (now.commit !== from.commit || now.branch !== from.branch) await job.putBack(m.id, dir, from)
      }
    }
  }

  private probe(option: '--check-system' | '--container-info') {
    const [cmd, ...args] = this.m.container!.probe
    return this.job.run(cmd, [...args, option], this.dir)
  }

  private async find(tool: ContainerTool, name: string): Promise<boolean> {
    const args = tool === 'toolbox' ? ['list', '-c'] : ['list', '--no-color']
    const r = await this.job.run(tool, args, this.dir)
    if (r.code !== 0) throw new Error(tr('box.list', { tool }))
    return r.out.split('\n').some((l) => l.trim().split(/[\s|]+/)[1] === name)
  }

  async prepare(play = false, extra?: string): Promise<void> {
    const { m, dir, job } = this
    if (process.platform !== 'linux' || !m.container) return
    const saved = store.container(m.id)
    const legacy = saved ? undefined : await legacyTool(m, dir)
    if (!saved && !legacy && extra === undefined && (await this.probe('--check-system')).code !== 20) {
      // The next checkout can need more than this one. Keep the old build across
      // that checkout even when the first request for a container comes later.
      if (!play) this.immutable = /^immutable .+/m.test((await this.probe('--container-info')).out)
      return
    }
    const { name } = m.container
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name)) throw new Error(tr('box.invalid'))
    const tools: ContainerTool[] = ['distrobox', 'toolbox']
    const available = tools.filter(installed)
    const preferred = saved ?? legacy
    let tool = preferred ?? available[0]
    if (!tool || !available.includes(tool)) throw new Error(tr('box.noTool', { tool: preferred ?? 'distrobox / toolbox' }))
    let exists = await this.find(tool, name)
    // A manually set up toolbox may be there even on a system with distrobox.
    if (!exists && !preferred && available.length === 2 && await this.find('toolbox', name)) {
      tool = 'toolbox'
      exists = true
    }
    const box = { tool, name }
    if (job.cancelled()) throw new Error(tr('job.cancelled'))
    if (!saved || !exists) {
      const title = tr(!exists && preferred ? 'box.missing' : 'box.title', { name })
      const text = tr('box.ask', { name, tool, game: m.title })
      const yes = await new Promise<boolean>((resolve) => {
        questions.set(m.id, resolve)
        job.emit({ gameId: m.id, type: 'container', title, text })
      })
      if (!yes) throw new Error(tr('box.declined'))
    }
    if (job.cancelled()) throw new Error(tr('job.cancelled'))

    // A working container from the old launcher needs no download or package changes.
    const check = exists && !play && !extra
    const status = check ? await inside(m.id, box, dir, job, [...m.container.probe, '--check-system']) : 0
    if (status !== 0 && status !== 1) throw new Error(tr('job.setupStopped', { code: status }))
    if (job.cancelled()) throw new Error(tr('job.cancelled'))
    if (!exists || extra || status === 1) {
      // Play and Add to Steam normally have no setup job of their own.
      if (play) job.emit({ gameId: m.id, type: 'start', kind: 'install' })
      try {
        await this.provision(box, exists, extra)
        if (play) job.emit({ gameId: m.id, type: 'done', ok: true, message: tr('job.ready', { game: m.title }) })
      } catch (e) {
        if (play) job.emit({ gameId: m.id, type: 'done', ok: false, message: (e as Error).message })
        throw e
      }
    }
    if (job.cancelled()) throw new Error(tr('job.cancelled'))
    await playScript(box, dir, m.exe!.posix)
    if (!saved) store.setContainer(m.id, tool)
    this.box = box
  }

  private async provision(box: Box, exists: boolean, extra?: string): Promise<void> {
    const { m, dir, job } = this
    const { name } = box
    const step = (message: string): void => job.emit({ gameId: m.id, type: 'step', n: 0, total: 4, message })
    const { code, out } = await this.probe('--container-info')
    const image = out.match(/^image (.+)$/m)?.[1] ?? ''
    if (code || out.match(/^name (.+)$/m)?.[1] !== name || !imagePattern.test(image)) throw new Error(tr('box.invalid'))
    const deps = packages(out.match(/^packages (.+)$/m)?.[1] ?? '')
    if (extra) deps.push(...packages(extra))
    if (!exists) {
      step(tr('box.creating', { name }))
      if (await job.job(create(box, image), { env: containerEnv(job.env) }) !== 0) throw new Error(tr('box.createFailed', { name }))
    }
    step(tr('box.packages', { name }))
    const install = ['sudo', '-n', 'dnf', 'install', '-y', ...new Set(deps)]
    if (await inside(m.id, box, dir, job, install) !== 0) throw new Error(tr('box.installFailed', { name }))
  }

  async executable(exe: string): Promise<string> {
    await this.prepare(true)
    return this.box ? join(this.dir, 'play-in-container.sh') : exe
  }

  async setup(argv: string[]): Promise<number> {
    const { m, dir, job } = this
    if (process.platform !== 'linux' || !m.container) return job.job(argv)
    // An update's child can require packages unknown to the old setup. The parent
    // restores that setup and returns 1, so keep the child's request before retrying once.
    let requested = false
    let required = false
    let extra = ''
    const line = (s: string): void => {
      if (s.startsWith('@container ')) requested = true
      if (s.trimStart().startsWith('Missing:')) required = true
      const deps = /^(?:(?:distrobox enter \S+ --|toolbox run -c \S+) )?sudo dnf install (?:-y )?(.+)$/.exec(s.trim())
      if (deps) extra = deps[1]
    }
    const options = argv.includes('--update') ? { env: { ...job.env, [m.container.launcherEnv]: '1' }, line } : undefined
    const rc = this.box ? await inside(m.id, this.box, dir, job, argv, line) : await job.job(argv, options)
    const retry = this.box ? required && !!extra : rc === 20 || requested
    if (!rc || !retry || job.cancelled()) return rc
    await this.prepare(false, extra)
    return this.protect(() => inside(m.id, this.box!, dir, job, argv))
  }
}
