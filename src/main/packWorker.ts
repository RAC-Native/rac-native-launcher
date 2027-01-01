// Checks and unpacks one downloaded texture pack, away from the window's thread. 7-Zip runs as WebAssembly and sees only two
// folders: the archive's and an empty one to write to.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { basename, dirname } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import SevenZip from '7z-wasm'
import type { TexturePack } from '@shared/types'
import { badListing } from './packList.ts'

const { pack, file, out } = workerData as { pack: TexturePack; file: string; out: string }

async function run(args: string[], line: (s: string) => void): Promise<boolean> {
  const z = await SevenZip({ print: line, printErr: () => undefined })
  for (const [name, root] of [['/in', dirname(file)], ['/out', out]]) {
    z.FS.mkdir(name)
    z.FS.mount(z.NODEFS, { root }, name)
  }
  try {
    // (typed as void; it returns 7-Zip's exit code)
    return ((z.callMain(args) as unknown) ?? 0) === 0
  } catch {
    return false
  }
}

async function work(): Promise<'checksum' | 'archive' | undefined> {
  const hash = createHash('sha256')
  for await (const data of createReadStream(file)) hash.update(data as Buffer)
  if (hash.digest('hex') !== pack.sha256) return 'checksum'

  const archive = '/in/' + basename(file)
  const list: string[] = []
  // (-spd: the name is a name, not a pattern)
  if (!await run(['l', '-slt', '-ba', '-spd', '--', archive], (s) => list.push(s)) || badListing(list, pack)) return 'archive'

  let done = 0, sent = -1
  const ok = await run(['x', '-y', '-bb1', '-bd', '-spd', '-o/out', '--', archive], (s) => {
    if (!s.startsWith('- ')) return
    const percent = Math.min(99, Math.floor((++done * 100) / pack.files))
    if (percent !== sent) parentPort!.postMessage({ percent: (sent = percent) })
  })
  return ok ? undefined : 'archive'
}

void work().then((error) => parentPort!.postMessage({ done: true, error }))
