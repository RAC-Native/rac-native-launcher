// The game's mods.txt is authoritative. The renderer never supplies a settings destination.
import { mkdir, opendir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { openPromise } from 'yauzl'
import type { PackAction, PackState } from '@shared/types'

const owners: Record<string, string> = {
  'SCUS-97199': 'rac1', 'SCES-50916': 'rac1', 'SCPS-15037': 'rac1',
  'SCUS-97268': 'rac2', 'SCES-51607': 'rac2', 'SCPS-15056': 'rac2', 'SCKA-20011': 'rac2',
  'SCUS-97353': 'rac3', 'SCES-52456': 'rac3', 'SCUS-97465': 'deadlocked', 'SCES-53285': 'deadlocked'
}
const prefix = 'pcsx2@'
const choice = /^pcsx2@(.+) (on|off|on-code)$/
const limit = 96 * 1024 * 1024

export function discCode(boot: string): string {
  return boot.toUpperCase().replace(/^([A-Z]{4})_(\d{3})\.(\d{2})$/, '$1-$2$3')
}

function serialOf(path: string): string {
  const name = basename(path).toLowerCase() === 'replacements' ? basename(dirname(path)) : basename(path)
  return name.replace(/\.zip$/i, '').toUpperCase()
}

export function textureName(name: string): boolean {
  const m = /^[a-f\d]{1,16}(?:-[a-f\d]{1,16})?(?:-r(?:(\d{1,16})x(\d{1,16})|([a-f\d]{1,16})))?-[a-f\d]{1,8}\.(?:dds|png)$/i.exec(name)
  if (!m) return false
  if (m[1]) return Number(m[1]) <= 65535 && Number(m[2]) <= 65535
  if (!m[3]) return true
  const region = Buffer.from(m[3].padStart(16, '0'), 'hex')
  return region.readInt16BE(0) >= region.readInt16BE(2) && region.readInt16BE(4) >= region.readInt16BE(6)
}

async function hasTexture(root: string): Promise<boolean> {
  const todo = [root]
  while (todo.length) {
    const dir = todo.pop()!
    for await (const e of await opendir(dir)) {
      if (e.isDirectory()) todo.push(join(dir, e.name))
      if (e.isFile() && textureName(e.name)) {
        const size = (await stat(join(dir, e.name))).size
        if (size > 0 && size <= limit) return true
      }
    }
  }
  return false
}

async function folder(path: string): Promise<boolean> {
  if (basename(path).toLowerCase() === 'replacements') return hasTexture(path)
  for await (const e of await opendir(path))
    if (e.isDirectory() && e.name.toLowerCase() === 'replacements') return hasTexture(join(path, e.name))
  return false
}

// Walk the central directory (including ZIP64) without extracting anything. Check one
// real stream and its CRC. A bad individual entry can still have a usable neighbour.
async function archive(path: string, serial: string): Promise<'empty' | 'zip' | undefined> {
  const file = await openPromise(path, { autoClose: false })
  let good = false, bad = false
  try {
    for await (const entry of file.eachEntry()) {
      if (good || entry.isEncrypted() || ![0, 8].includes(entry.compressionMethod)) continue
      const parts = entry.fileName.split('/')
      if (!textureName(parts.pop()!) || parts.some((s) => s.toLowerCase() === 'dumps' || (owners[s.toUpperCase()] && s.toUpperCase() !== serial))) continue
      if (entry.compressedSize > limit || entry.uncompressedSize > limit) continue
      try {
        const input = await file.openReadStreamPromise(entry)
        let crc = 0, bytes = 0
        for await (const data of input) {
          bytes += data.length
          if (bytes > limit) break
          crc = crc32(data, crc)
        }
        good = bytes > 0 && bytes === entry.uncompressedSize && crc === entry.crc32
        if (!good) bad = true
      } catch {
        bad = true
      }
    }
    return good ? undefined : bad ? 'zip' : 'empty'
  } finally {
    file.close()
  }
}

async function check(game: string, path: string, installed: string): Promise<PackState> {
  const serial = serialOf(path)
  const state: PackState = { path, serial, installed, enabled: false }
  if (!isAbsolute(path) || /[\0\r\n]/.test(path) || !owners[serial]) return { ...state, error: 'name' }
  if (owners[serial] !== game) return { ...state, error: 'wrong', owner: owners[serial] }
  const info = await stat(path).catch(() => null)
  if (!info) return { ...state, error: 'missing' }
  if (info.isFile() && /\.zip$/i.test(path)) state.error = await archive(path, serial).catch(() => 'zip' as const)
  else if (info.isDirectory() && !/\.zip$/i.test(path)) {
    if (!await folder(path).catch(() => false)) state.error = 'empty'
  } else state.error = 'name'
  return state
}

const writing = new Set<string>()
export async function packChoice(dir: string, game: string, installed: string, action: PackAction): Promise<PackState> {
  const file = join(dir, 'mods.txt')
  if (action.kind !== 'read') {
    if (writing.has(file)) throw new Error('mods.txt')
    writing.add(file)
  }
  try {
    const text = await readFile(file, 'utf8').catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return ''
      throw e
    })
    const lines = text.split(/\r?\n/)
    const current = lines.map((s) => choice.exec(s)).filter((m) => !!m).at(-1)
    const none: PackState = { enabled: false, installed }
    if (!current && action.kind !== 'pick') return none
    const path = action.kind === 'pick' ? (isAbsolute(action.path) ? resolve(action.path) : action.path) : current![1]
    const state = action.kind === 'remove' ? none : await check(game, path, installed)
    if (action.kind === 'read') return { ...state, enabled: current?.[2] === 'on' }
    if (state.error && action.kind !== 'disable') return state
    const keep = lines.filter((s) => !choice.test(s))
    if (keep.at(-1) === '') keep.pop()
    if (action.kind !== 'remove') {
      state.enabled = action.kind !== 'disable'
      keep.push(prefix + path + (state.enabled ? ' on' : ' off'))
    }
    await mkdir(dir, { recursive: true })
    const tmp = file + '.' + randomUUID()
    try {
      await writeFile(tmp, keep.length ? keep.join('\n') + '\n' : '', { flag: 'wx' })
      await rename(tmp, file)
    } finally {
      await rm(tmp, { force: true })
    }
    return state
  } finally {
    if (action.kind !== 'read') writing.delete(file)
  }
}
