// A settings file of "key=value" or "key value" lines: read, and some of its lines changed while the others stay as they are.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

function splitLine(line: string, sep: string): [string, string] | null {
  const i = line.indexOf(sep)
  if (i <= 0) return null
  return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
}

/** The file's text; '' when there is no file. Any other error is the caller's: a file that is there but cannot be read
 * now must never be taken as empty, and then written over. */
async function textOf(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw e
  }
}

export async function readValues(path: string, sep: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const line of (await textOf(path)).split(/\r?\n/)) {
    const kv = splitLine(line, sep)
    if (kv) out[kv[0]] = kv[1]
  }
  return out
}

/** (Windows: a program that has the old file open at that moment, the game or an antivirus, refuses the rename for a while) */
async function replace(tmp: string, path: string): Promise<void> {
  for (let n = 0; ; n++) {
    try {
      return await rename(tmp, path)
    } catch (e) {
      if (process.platform !== 'win32' || n === 5) throw e
      await new Promise((r) => setTimeout(r, 50 << n))
    }
  }
}

/** one change at a time per file: each reads what the one before it wrote */
const queue = new Map<string, Promise<void>>()

/** Changes lines of the file (new keys go at its end). `values` gives them from the ones the file has now. */
export function changeValues(path: string, sep: string, values: (have: Record<string, string>) => Record<string, string>): Promise<void> {
  const job = (queue.get(path) ?? Promise.resolve()).then(async () => {
    const left = { ...values(await readValues(path, sep)) }
    const lines = (await textOf(path)).split(/\r?\n/).map((line) => {
      const kv = splitLine(line, sep)
      if (!kv || !(kv[0] in left)) return line
      const v = left[kv[0]]
      delete left[kv[0]]
      return `${kv[0]}${sep}${v}`
    })
    while (lines.length && lines[lines.length - 1] === '') lines.pop()
    for (const [k, v] of Object.entries(left)) lines.push(`${k}${sep}${v}`)
    await mkdir(dirname(path), { recursive: true })
    // (a new file then a rename: whoever reads it, the game too, finds the old file or the new one, never half of it)
    const tmp = path + '.launcher-tmp'
    try {
      await writeFile(tmp, lines.join('\n') + '\n')
      await replace(tmp, path)
    } catch (e) {
      await rm(tmp, { force: true })
      throw e
    }
  })
  const settled = job.catch(() => undefined)
  queue.set(path, settled)
  void settled.then(() => queue.get(path) === settled && queue.delete(path))
  return job
}
