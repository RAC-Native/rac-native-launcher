// Copies of a game's memory card folder (userData/backups/<game>/<stamp>-<reason>/), made before an update or an install
// and on demand; the newest `backupsKept` are kept. A restore first copies the current card, so nothing is ever lost.
import { app } from 'electron'
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { Backup } from '@shared/types'
import { tr } from './lang'
import * as store from './store'

function root(id: string): string {
  return join(app.getPath('userData'), 'backups', id)
}

async function walk(dir: string): Promise<{ files: number; bytes: number }> {
  let files = 0
  let bytes = 0
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      const r = await walk(p)
      files += r.files
      bytes += r.bytes
    } else if (e.isFile()) {
      files++
      bytes += (await stat(p)).size
    }
  }
  return { files, bytes }
}

export async function list(id: string): Promise<Backup[]> {
  const r = root(id)
  if (!existsSync(r)) return []
  const out: Backup[] = []
  for (const name of await readdir(r)) {
    if (name.endsWith('.part')) continue
    try {
      const meta = JSON.parse(await readFile(join(r, name, 'backup.json'), 'utf8')) as Backup
      out.push({ ...meta, id: name })
    } catch {
      // (a folder left half made by a crash: not listed)
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** Copies the memory card folder; null when there is nothing in it to keep. */
export async function make(id: string, saves: string | undefined, reason: Backup['reason'], keepAll = false): Promise<Backup | null> {
  if (!saves || !existsSync(saves)) return null
  const size = await walk(saves)
  if (!size.files) return null
  const date = new Date().toISOString()
  const name = `${date.replace(/[:.]/g, '-')}-${reason}`
  const dir = join(root(id), name)
  const tmp = dir + '.part'
  await mkdir(tmp, { recursive: true })
  await cp(saves, join(tmp, 'card'), { recursive: true, preserveTimestamps: true })
  const meta: Backup = { id: name, date, reason, files: size.files, bytes: size.bytes }
  await writeFile(join(tmp, 'backup.json'), JSON.stringify(meta, null, 2))
  await rename(tmp, dir)
  if (!keepAll) await prune(id)
  return meta
}

async function prune(id: string): Promise<void> {
  const keep = Math.max(1, store.prefs().backupsKept)
  const all = await list(id)
  for (const b of all.slice(keep)) await rm(join(root(id), b.id), { recursive: true, force: true })
}

/** Puts a copy back: the current card is copied first (reason "restore"), then replaced file by file. */
export async function restore(id: string, saves: string | undefined, backupId: string): Promise<void> {
  if (!saves) throw new Error(tr('err.noSaves'))
  const all = await list(id)
  const b = all.find((x) => x.id === backupId)
  if (!b) throw new Error(tr('err.noBackup'))
  const src = join(root(id), b.id, 'card')
  // (the folder's name comes from the listing, never from the caller: it must stay inside the backups folder)
  if (relative(root(id), src).startsWith('..')) throw new Error(tr('err.noBackup'))
  // (no pruning yet: it could remove the very copy being restored)
  await make(id, saves, 'restore', true)
  // the card is moved aside, the copy put in its place, then the old one removed
  const aside = saves + '.before-restore'
  await rm(aside, { recursive: true, force: true })
  if (existsSync(saves)) await rename(saves, aside)
  try {
    await cp(src, saves, { recursive: true, preserveTimestamps: true })
  } catch (e) {
    await rm(saves, { recursive: true, force: true })
    if (existsSync(aside)) await rename(aside, saves)
    throw e
  }
  await rm(aside, { recursive: true, force: true })
  await prune(id)
}
