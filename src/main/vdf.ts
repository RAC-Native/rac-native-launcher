// Steam's binary KeyValues (shortcuts.vdf): a map is 0x00 name {...} 0x08, a string 0x01 name value, an int 0x02 name
// int32. Floats (0x03) and 64-bit ints (0x07) are read and written back as they were; any other type stops the parse,
// so a file this does not understand is never rewritten.

export class F32 {
  constructor(public v: number) {}
}
export type VdfValue = string | number | bigint | F32 | VdfMap
export interface VdfMap {
  [k: string]: VdfValue
}

export function parse(buf: Buffer): VdfMap {
  let pos = 0
  const cstr = (): string => {
    const end = buf.indexOf(0, pos)
    if (end < 0) throw new Error('vdf: unterminated string')
    const s = buf.toString('utf8', pos, end)
    pos = end + 1
    return s
  }
  const map = (): VdfMap => {
    const out: VdfMap = {}
    for (;;) {
      if (pos >= buf.length) throw new Error('vdf: unexpected end')
      const t = buf[pos++]
      if (t === 0x08) return out
      const k = cstr()
      if (t === 0x00) out[k] = map()
      else if (t === 0x01) out[k] = cstr()
      else if (t === 0x02) {
        out[k] = buf.readInt32LE(pos)
        pos += 4
      } else if (t === 0x03) {
        out[k] = new F32(buf.readFloatLE(pos))
        pos += 4
      } else if (t === 0x07) {
        out[k] = buf.readBigUInt64LE(pos)
        pos += 8
      } else throw new Error(`vdf: unknown type ${t}`)
    }
  }
  const root = map()
  return root
}

export function write(root: VdfMap): Buffer {
  const parts: Buffer[] = []
  const byte = (b: number): void => void parts.push(Buffer.from([b]))
  const cstr = (s: string): void => void parts.push(Buffer.from(s + '\0', 'utf8'))
  const map = (m: VdfMap): void => {
    for (const [k, v] of Object.entries(m)) {
      if (typeof v === 'string') {
        byte(0x01)
        cstr(k)
        cstr(v)
      } else if (typeof v === 'number') {
        byte(0x02)
        cstr(k)
        const b = Buffer.alloc(4)
        b.writeInt32LE(v | 0)
        parts.push(b)
      } else if (typeof v === 'bigint') {
        byte(0x07)
        cstr(k)
        const b = Buffer.alloc(8)
        b.writeBigUInt64LE(v)
        parts.push(b)
      } else if (v instanceof F32) {
        byte(0x03)
        cstr(k)
        const b = Buffer.alloc(4)
        b.writeFloatLE(v.v)
        parts.push(b)
      } else {
        byte(0x00)
        cstr(k)
        map(v)
      }
    }
    byte(0x08)
  }
  map(root)
  return Buffer.concat(parts)
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(s: string): number {
  let c = 0xffffffff
  for (const b of Buffer.from(s, 'utf8')) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** A non-Steam shortcut's id, as Steam makes it: crc32(exe + name) with the top bit set (unsigned). */
export function shortcutId(exe: string, name: string): number {
  return (crc32(exe + name) | 0x80000000) >>> 0
}
