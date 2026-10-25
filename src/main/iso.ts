// Reads a PS2 disc image's SYSTEM.CNF (ISO 9660, 2048-byte sectors) to tell which game and version it is.
import { open } from 'node:fs/promises'

const SECTOR = 2048

async function readAt(fh: import('node:fs/promises').FileHandle, pos: number, len: number): Promise<Buffer> {
  const buf = Buffer.alloc(len)
  const { bytesRead } = await fh.read(buf, 0, len, pos)
  return buf.subarray(0, bytesRead)
}

/** SYSTEM.CNF's keys (BOOT2, VER, VMODE...), or null when the file is not a plain PS2 ISO 9660 image. */
export async function readSystemCnf(path: string): Promise<Record<string, string> | null> {
  const fh = await open(path, 'r')
  try {
    const pvd = await readAt(fh, 16 * SECTOR, SECTOR)
    if (pvd.length < 190 || pvd[0] !== 1 || pvd.toString('ascii', 1, 6) !== 'CD001') return null
    // the root directory's record sits at offset 156 of the primary volume descriptor
    const rootLba = pvd.readUInt32LE(156 + 2)
    const rootSize = pvd.readUInt32LE(156 + 10)
    const dir = await readAt(fh, rootLba * SECTOR, Math.min(rootSize, 64 * SECTOR))
    let off = 0
    while (off < dir.length) {
      const len = dir[off]
      if (len === 0) {
        // records never cross a sector: skip to the next one
        off = (Math.floor(off / SECTOR) + 1) * SECTOR
        continue
      }
      const nameLen = dir[off + 32]
      const name = dir.toString('ascii', off + 33, off + 33 + nameLen).toUpperCase()
      if (name === 'SYSTEM.CNF;1' || name === 'SYSTEM.CNF') {
        const lba = dir.readUInt32LE(off + 2)
        const size = dir.readUInt32LE(off + 10)
        const text = (await readAt(fh, lba * SECTOR, Math.min(size, 4096))).toString('latin1')
        const kv: Record<string, string> = {}
        for (const line of text.split(/\r?\n/)) {
          const i = line.indexOf('=')
          if (i > 0) kv[line.slice(0, i).trim()] = line.slice(i + 1).trim()
        }
        return kv
      }
      off += len
    }
    return null
  } finally {
    await fh.close()
  }
}

/** The boot executable's name from BOOT2 ("cdrom0:\SCUS_972.68;1" -> "SCUS_972.68"). */
export function bootName(cnf: Record<string, string>): string {
  return (cnf.BOOT2 ?? '').replace(/^cdrom0:\\?/i, '').split(';')[0]
}
