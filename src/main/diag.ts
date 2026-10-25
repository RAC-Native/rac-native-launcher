// What helps a bug report: the game's output of its last run (userData/logs/<game>.log, the run before as
// <game>.prev.log), this computer's description, and a GitHub issue filled with both (opened in the browser: the
// player reads it and sends it, nothing is sent by the launcher).
import { app, shell } from 'electron'
import { execFile } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readSync, renameSync, statSync, writeSync } from 'node:fs'
import { arch, cpus, release, totalmem, version as osVersion } from 'node:os'
import { join } from 'node:path'
import type { CrashInfo, GameManifest } from '@shared/types'

export function logFile(id: string, prev = false): string {
  return join(app.getPath('logs'), `${id}${prev ? '.prev' : ''}.log`)
}

/**
 * A run's log: the game writes straight into the file (its stdout and stderr are the file), so it keeps running, and
 * keeps its log, when the launcher closes; the last lines are read back from the file when it exits.
 */
export class RunLog {
  readonly fd: number
  private file: string
  constructor(id: string) {
    this.file = logFile(id)
    mkdirSync(join(this.file, '..'), { recursive: true })
    if (existsSync(this.file)) renameSync(this.file, logFile(id, true))
    this.fd = openSync(this.file, 'w')
  }
  note(text: string): void {
    try {
      writeSync(this.fd, text)
    } catch {
      // (closed already)
    }
  }
  close(): void {
    try {
      closeSync(this.fd)
    } catch {
      // (closed already)
    }
  }
  /** The last n lines (from the last 64 KB of the file). */
  tail(n: number): string[] {
    try {
      const size = statSync(this.file).size
      const len = Math.min(size, 64 << 10)
      const buf = Buffer.alloc(len)
      const fd = openSync(this.file, 'r')
      readSync(fd, buf, 0, len, size - len)
      closeSync(fd)
      return buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim()).slice(-n)
    } catch {
      return []
    }
  }
}

function git(dir: string, args: string[]): Promise<string> {
  return new Promise((done) => execFile('git', args, { cwd: dir, windowsHide: true, timeout: 5000 }, (_e, out) => done(String(out ?? '').trim())))
}

export async function systemInfo(m?: GameManifest, dir?: string): Promise<string> {
  const gpu = (await app.getGPUInfo('basic').catch(() => null)) as { gpuDevice?: { vendorId: number; deviceId: number; active?: boolean; driverVendor?: string; driverVersion?: string }[] } | null
  const g = gpu?.gpuDevice?.find((d) => d.active) ?? gpu?.gpuDevice?.[0]
  const lines = [
    `Launcher: ${app.getVersion()}${app.isPackaged ? '' : ' (from the sources)'} · Electron ${process.versions.electron}`,
    `System: ${process.platform} ${release()} (${osVersion()}) ${arch()}`,
    `CPU: ${cpus()[0]?.model ?? '?'} × ${cpus().length}`,
    `Memory: ${(totalmem() / 2 ** 30).toFixed(1)} GB`,
    g ? `GPU: vendor 0x${g.vendorId.toString(16)} device 0x${g.deviceId.toString(16)}${g.driverVersion ? ` · driver ${g.driverVendor ?? ''} ${g.driverVersion}` : ''}` : 'GPU: ?'
  ]
  if (process.env.SteamDeck === '1') lines.push('Steam Deck: yes')
  if (m) {
    lines.push(`Game: ${m.fullTitle} (${m.project ?? m.id})`)
    if (dir && existsSync(join(dir, '.git'))) {
      const [head, branch, dirty] = await Promise.all([git(dir, ['rev-parse', '--short', 'HEAD']), git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']), git(dir, ['status', '--porcelain', '-uno'])])
      lines.push(`Version: ${head} on ${branch}${dirty ? ' (changed locally)' : ''}`)
    }
  }
  return lines.join('\n')
}

/** Opens github.com/<repo>/issues/new with the crash's details (the URL is kept under about 7,000 characters). */
export async function report(m: GameManifest, dir: string | undefined, crash: CrashInfo): Promise<void> {
  const repo = /^https:\/\/github\.com\/([^/]+\/[^/.]+)/.exec(m.repo ?? '')?.[1]
  if (!repo) throw new Error('no GitHub repository')
  const how = crash.signal ? `signal ${crash.signal}` : `exit code ${crash.code}`
  const info = await systemInfo(m, dir)
  let tail = crash.tail.slice(-60)
  const make = (): string =>
    [
      '**What happened**',
      '',
      '<!-- what you were doing when the game closed -->',
      '',
      `**The game closed** (${how})`,
      '',
      '```',
      info,
      '```',
      '',
      '<details><summary>The last lines of the log</summary>',
      '',
      '```',
      ...tail,
      '```',
      '',
      '</details>'
    ].join('\n')
  let body = make()
  while (encodeURIComponent(body).length > 6500 && tail.length > 5) {
    tail = tail.slice(Math.ceil(tail.length / 4))
    body = make()
  }
  const title = `Crash: ${how}`
  await shell.openExternal(`https://github.com/${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`)
}
