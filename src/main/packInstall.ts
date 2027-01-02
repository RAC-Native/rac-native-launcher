// The texture packs the launcher can install (games/*.json, "texturePacks"). They are other people's work: the player downloads
// the archive from its author's page, and the launcher checks that file, unpacks it and can delete it again.
import { mkdir, readdir, readFile, rename, rm, stat, statfs, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import type { OfferError, OfferState, TexturePack } from '@shared/types'
import { isDownload } from './packList.ts'

const jobs = new Map<string, number>()
/** An install or a removal of this pack is under way. */
export const packBusy = (root: string): boolean => jobs.has(root)

/** The folder the game is given: named after the disc, as PCSX2 does. */
export const packFolder = (root: string, pack: TexturePack): string => join(root, pack.serial)

/** Where the browser puts downloads. Windows can fail to name the folder, and a Linux desktop without one names the home folder. */
export function downloadsFolder(named: () => string, home: string): string {
  let dir = home
  try {
    dir = named()
  } catch { /* the usual one below */ }
  return dir === home ? join(home, 'Downloads') : dir
}

async function download(dir: string, pack: TexturePack): Promise<{ found?: string; stamp?: string }> {
  for (const name of await readdir(dir).catch(() => [])) {
    if (!isDownload(name, pack)) continue
    const path = join(dir, name)
    // (a download still running is shorter)
    const s = await stat(path).catch(() => null)
    if (s?.isFile() && s.size === pack.bytes) return { found: path, stamp: `${path} ${s.mtimeMs} ${s.ino}` }
  }
  return {}
}

/** `root`: this pack's own folder, nothing else is in it. */
export async function offerState(root: string, downloads: string, pack: TexturePack): Promise<OfferState> {
  if (jobs.has(root)) return { state: 'busy', percent: jobs.get(root), downloads }
  const there = await stat(packFolder(root, pack)).then((s) => s.isDirectory()).catch(() => false)
  const sum = there ? await readFile(join(root, 'installed.txt'), 'utf8').catch(() => '') : ''
  if (there && sum.trim() === pack.sha256) return { state: 'installed', folder: packFolder(root, pack), downloads }
  return { state: there ? 'old' : 'none', ...(await download(downloads, pack)), downloads }
}

function unpack(worker: string, pack: TexturePack, file: string, out: string, progress: (n: number) => void): Promise<OfferError | undefined> {
  return new Promise((done) => {
    const w = new Worker(worker, { workerData: { pack, file, out } })
    w.on('message', (m: { percent?: number; done?: boolean; error?: OfferError }) => (m.done ? done(m.error) : progress(m.percent!)))
    w.on('error', () => done('archive'))
    w.on('exit', () => done('archive'))
  })
}

/** Checks the downloaded file and unpacks it. The pack that was there is replaced only when the new one is complete. */
export async function installPack(root: string, pack: TexturePack, file: string, worker: string): Promise<OfferError | undefined> {
  if (jobs.has(root)) return 'write'
  jobs.set(root, 0)
  const fresh = root + '.new'
  try {
    const size = await stat(file).then((s) => (s.isFile() ? s.size : -1)).catch(() => -1)
    if (size !== pack.bytes) return 'checksum'
    await rm(fresh, { recursive: true, force: true })
    await mkdir(fresh, { recursive: true })
    const disk = await statfs(fresh)
    // (each file also fills its last block)
    if (disk.bavail * disk.bsize < pack.unpacked + pack.files * 4096) return 'space'
    const error = await unpack(worker, pack, file, fresh, (n) => jobs.set(root, n))
    if (error) return error
    await writeFile(join(fresh, 'installed.txt'), pack.sha256 + '\n')
    await rm(root, { recursive: true, force: true })
    await rename(fresh, root)
    return undefined
  } catch {
    return 'write'
  } finally {
    await rm(fresh, { recursive: true, force: true }).catch(() => undefined)
    jobs.delete(root)
  }
}

export async function removePack(root: string): Promise<void> {
  if (jobs.has(root)) return
  jobs.set(root, 0)
  try {
    await rm(root, { recursive: true, force: true })
  } finally {
    jobs.delete(root)
  }
}
