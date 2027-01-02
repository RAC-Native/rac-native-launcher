// A folder's listing for the interface's own file browser (a controller cannot drive the system's dialogs), the
// places to start from, and the free space where a game goes.
import { existsSync } from 'node:fs'
import { readdir, stat, statfs } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, parse } from 'node:path'
import type { DirListing, DiskSpace, Place } from '@shared/types'

const WIN = process.platform === 'win32'

export async function listDir(path: string | null, kind: 'iso' | 'folder' | 'zip' | '7z'): Promise<DirListing> {
  const p = path || homedir()
  const parent = dirname(p) !== p ? dirname(p) : undefined
  try {
    const ents = await readdir(p, { withFileTypes: true })
    const out: DirListing['entries'] = []
    for (const e of ents) {
      if (e.name.startsWith('.')) continue
      const full = join(p, e.name)
      let dir = e.isDirectory()
      if (e.isSymbolicLink()) dir = await stat(full).then((s) => s.isDirectory()).catch(() => false)
      if (dir) out.push({ name: e.name, path: full, dir: true })
      else if ((kind === 'iso' && /\.iso$/i.test(e.name)) || (kind === 'zip' && /\.zip$/i.test(e.name)) || (kind === '7z' && /\.7z$/i.test(e.name))) {
        const size = await stat(full).then((s) => s.size).catch(() => undefined)
        out.push({ name: e.name, path: full, dir: false, size })
      }
    }
    out.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) : a.dir ? 1 : -1))
    return { path: p, parent, entries: out }
  } catch (e) {
    return { path: p, parent, entries: [], error: (e as Error).message }
  }
}

export async function places(): Promise<Place[]> {
  const home = homedir()
  const out: Place[] = [{ name: '~', path: home, kind: 'home' }]
  for (const [name, kind] of [['Downloads', 'downloads'], ['Documents', 'documents'], ['Desktop', 'desktop']] as const) {
    const p = join(home, name)
    if (existsSync(p)) out.push({ name, path: p, kind })
  }
  // removable drives and other disks
  const roots: string[] = []
  if (WIN) for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') roots.push(`${l}:\\`)
  else if (process.platform === 'darwin') roots.push(...(await readdir('/Volumes').catch(() => [])).map((v) => join('/Volumes', v)))
  else {
    const user = process.env.USER ?? ''
    for (const base of [join('/run/media', user), '/run/media', '/media', join('/media', user), '/mnt']) {
      for (const v of await readdir(base).catch(() => [])) roots.push(join(base, v))
    }
  }
  for (const r of roots) {
    // (hidden and system volumes: .timemachine, macOS's Recovery)
    if (/^\./.test(parse(r).base) || (process.platform === 'darwin' && parse(r).base === 'Recovery')) continue
    const ok = await stat(r).then((s) => s.isDirectory()).catch(() => false)
    if (ok && !out.some((o) => o.path === r)) out.push({ name: WIN ? r.slice(0, 2) : parse(r).base, path: r, kind: 'drive' })
  }
  return out
}

export async function diskSpace(dir: string, neededGB: number): Promise<DiskSpace> {
  let p = dir
  while (!existsSync(p) && dirname(p) !== p) p = dirname(p)
  const s = await statfs(p)
  return { path: p, freeGB: (s.bavail * s.bsize) / 2 ** 30, neededGB }
}
