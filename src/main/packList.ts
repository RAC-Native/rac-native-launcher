// What a downloaded texture pack may contain, and which file in the downloads is it.
import type { TexturePack } from '@shared/types'
import { textureName } from './packs.ts'

const FOLDER = /^[\w-][\w .-]*$/
const LIMIT = 96 * 1024 * 1024

/** Reads 7-Zip's technical listing ("l -slt -ba"). True when the archive is not exactly what the entry describes: anything
 * besides textures under <serial>/replacements, a link, a name twice, or another number of files or bytes. */
export function badListing(lines: string[], pack: TexturePack): boolean {
  const entries: Record<string, string>[] = []
  for (const line of lines) {
    // (the first line starts with the erased "Scan" progress)
    const m = /^(?:.*[\b])?([A-Z][\w ]*) = (.*)$/.exec(line)
    if (!m) continue
    if (m[1] === 'Path') entries.push({})
    const e = entries.at(-1)
    if (!e) return true
    e[m[1]] = m[2]
  }
  const seen = new Set<string>()
  let files = 0, bytes = 0
  for (const e of entries) {
    const parts = e.Path.split('/')
    const attributes = e.Attributes ?? ''
    // (Unix modes follow the Windows letters: "A -rw-r--r--"; a link is "lrwx...")
    if (/(?:^| )[lbcps][r-][w-]/.test(attributes) || /(?:^|[A-Z])L/.test(attributes.split(' ')[0]) || e['Symbolic Link'] || e['Hard Link'] || e.Encrypted === '+') return true
    if (seen.has(e.Path.toLowerCase())) return true
    seen.add(e.Path.toLowerCase())
    const folder = /^D/.test(attributes) || e.Folder === '+'
    const name = folder ? undefined : parts.pop()!
    if (parts[0] !== pack.serial || (parts.length > 1 && parts[1] !== 'replacements') || !parts.every((p) => FOLDER.test(p))) return true
    if (name === undefined) continue
    const size = Number(e.Size)
    if (parts.length < 2 || !textureName(name) || !(size > 0 && size <= LIMIT)) return true
    files++
    bytes += size
  }
  return !files || files !== pack.files || bytes !== pack.unpacked
}

/** Whether a name in the downloads is this pack's file: the same, or the browser's copy of it ("pack (1).7z"). */
export function isDownload(name: string, pack: TexturePack): boolean {
  const dot = pack.file.lastIndexOf('.')
  const stem = pack.file.slice(0, dot), ext = pack.file.slice(dot)
  return name === pack.file || (name.startsWith(stem) && name.endsWith(ext) && /^ ?\(\d+\)$/.test(name.slice(stem.length, -ext.length)))
}
