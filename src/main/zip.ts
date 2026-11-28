// A small zip reader (stored and deflated entries, no zip64): enough for a movie subtitle pack.
import { inflateRawSync } from 'node:zlib'

export interface ZipEntry {
  /** the entry's path in the zip, with forward slashes */
  name: string
  size: number
  read(): Buffer
}

export function zipEntries(buf: Buffer): ZipEntry[] {
  // the end of central directory record: the last 22 bytes, or before them a comment of up to 64 KB
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('This file is not a zip.')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const out: ZipEntry[] = []
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('The zip is damaged.')
    const method = buf.readUInt16LE(p + 10)
    const csize = buf.readUInt32LE(p + 20)
    const size = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28)
    const elen = buf.readUInt16LE(p + 30)
    const clen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nlen).replace(/\\/g, '/')
    p += 46 + nlen + elen + clen
    out.push({
      name,
      size,
      read: () => {
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
        const data = buf.subarray(start, start + csize)
        if (method === 0) return Buffer.from(data)
        if (method === 8) return inflateRawSync(data)
        throw new Error(`${name}: a compression this reader does not know (${method}).`)
      }
    })
  }
  return out
}
