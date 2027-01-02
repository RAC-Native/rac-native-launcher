import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import SevenZip from '7z-wasm'
import { downloadsFolder, installPack, offerState, packFolder, removePack } from '../src/main/packInstall.ts'
import { badListing, isDownload } from '../src/main/packList.ts'
import type { GameManifest, TexturePack } from '../src/shared/types.ts'

const worker = fileURLToPath(new URL('../src/main/packWorker.ts', import.meta.url))
const image = '0123456789abcdef-00005555-00001e13.dds'
const good = { [`SCUS-97199/replacements/${image}`]: 'one', [`SCUS-97199/replacements/UI/${image.replace('0123', '4567')}`]: 'three' }
let dir: string, root: string, downloads: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'É prova '))
  root = join(dir, 'packs', 'test')
  downloads = join(dir, 'Scaricati')
  await mkdir(downloads)
})
afterEach(async () => rm(dir, { recursive: true, force: true }))

/** Packs the files for real, and describes them as an entry of games/*.json does. */
async function make(files: Record<string, string>, more: Partial<TexturePack> = {}): Promise<TexturePack> {
  const z = await SevenZip({ print: () => undefined })
  for (const [name, text] of Object.entries(files)) {
    z.FS.mkdirTree('/w/' + name.slice(0, name.lastIndexOf('/')))
    z.FS.writeFile('/w/' + name, text)
  }
  z.FS.chdir('/w')
  z.callMain(['a', '/a.7z', '.'])
  const data = Buffer.from(z.FS.readFile('/a.7z'))
  await writeFile(join(downloads, 'pack.7z'), data)
  return {
    id: 'test', name: 'Test', author: 'Someone', page: 'https://example.com/', serial: 'SCUS-97199', region: 'USA', file: 'pack.7z',
    bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
    files: Object.keys(files).length, unpacked: Object.values(files).join('').length, ...more
  }
}

test('finds the download, installs it, sees a new version, and removes only its own folder', async () => {
  const pack = await make(good)
  const before = await offerState(root, downloads, pack)
  assert.deepEqual([before.state, before.found], ['none', join(downloads, 'pack.7z')])
  // (downloaded again under the same name)
  const data = await readFile(before.found!)
  await new Promise((r) => setTimeout(r, 20))
  await writeFile(before.found!, data)
  assert.notEqual((await offerState(root, downloads, pack)).stamp, before.stamp)
  await mkdir(join(dir, 'packs', 'mine'), { recursive: true })
  assert.equal(await installPack(root, pack, before.found!, worker), undefined)
  for (const [name, text] of Object.entries(good)) assert.equal(await readFile(join(root, name), 'utf8'), text)
  const after = await offerState(root, downloads, pack)
  assert.deepEqual([after.state, after.folder], ['installed', packFolder(root, pack)])
  assert.equal((await offerState(root, downloads, { ...pack, sha256: '0'.repeat(64) })).state, 'old')
  await removePack(root)
  assert.equal((await offerState(root, downloads, pack)).state, 'none')
  assert.deepEqual(await readdir(join(dir, 'packs')), ['mine'])
  assert.ok(existsSync(join(downloads, 'pack.7z')))
})

test('a wrong, short or unexpected archive installs nothing and keeps the pack that was there', async () => {
  const pack = await make(good)
  const file = join(downloads, 'pack.7z')
  assert.equal(await installPack(root, pack, file, worker), undefined)
  assert.equal(await installPack(root, { ...pack, sha256: '0'.repeat(64) }, file, worker), 'checksum')
  assert.equal(await installPack(root, { ...pack, bytes: pack.bytes + 1 }, file, worker), 'checksum')
  assert.equal(await installPack(root, pack, join(downloads, 'none.7z'), worker), 'checksum')
  assert.equal(await installPack(root, { ...pack, unpacked: 1e18 }, file, worker), 'space')
  assert.equal(await installPack(root, { ...pack, files: 3 }, file, worker), 'archive')
  for (const extra of ['SCUS-97199/replacements/run.sh', 'SCUS-97199/readme.txt', `other/${image}`]) {
    assert.equal(await installPack(root, await make({ ...good, [extra]: 'x' }), file, worker), 'archive', extra)
  }
  await writeFile(file, 'not an archive')
  const junk = { ...pack, bytes: 14, sha256: createHash('sha256').update('not an archive').digest('hex') }
  assert.equal(await installPack(root, junk, file, worker), 'archive')
  assert.equal((await offerState(root, downloads, pack)).state, 'installed')
  assert.deepEqual(await readdir(join(dir, 'packs')), ['test'])
})

test('a listing with a path outside its folder, a link, a repeated name or a huge file is refused', async () => {
  const pack = { ...(await make(good)), files: 1, unpacked: 3 }
  const path = `SCUS-97199/replacements/${image}`
  const entry = (p: string, more: string[] = []): string[] => [`Path = ${p}`, 'Size = 3', 'Attributes = A', ...more, '']
  assert.equal(badListing(entry(path), pack), false)
  for (const p of [`../${image}`, `/${path}`, `C:/${path}`, `SCUS-97199/replacements/../../${image}`, `SCUS-97199\\replacements\\${image}`, `SCES-50916/replacements/${image}`]) {
    assert.equal(badListing(entry(p), pack), true, p)
  }
  assert.equal(badListing(entry(path, ['Attributes = A lrwxrwxrwx']), pack), true)
  assert.equal(badListing(entry(path, ['Symbolic Link = /etc/passwd']), pack), true)
  assert.equal(badListing(entry(path, ['Encrypted = +']), pack), true)
  assert.equal(badListing([...entry(path), ...entry(path.toUpperCase())], { ...pack, files: 2, unpacked: 6 }), true)
  assert.equal(badListing(entry(path, ['Size = 200000000']), { ...pack, unpacked: 200000000 }), true)
  assert.equal(badListing([], { ...pack, files: 0, unpacked: 0 }), true)
})

test("a browser's second copy of the download counts, other files do not", async () => {
  const pack = await make(good)
  for (const n of ['pack.7z', 'pack (1).7z', 'pack(2).7z']) assert.ok(isDownload(n, pack), n)
  for (const n of ['pack.7z.part', 'pack.zip', 'my pack.7z', 'pack (1).7z.crdownload', 'pack-old.7z']) assert.ok(!isDownload(n, pack), n)
})

test('every pack offered is described in full, with a page to open and no direct download', () => {
  const games = new URL('../games/', import.meta.url)
  for (const f of readdirSync(games).filter((n) => n.endsWith('.json'))) {
    const m = JSON.parse(readFileSync(new URL(f, games), 'utf8')) as GameManifest
    for (const p of m.texturePacks ?? []) {
      assert.match(p.id, /^[a-z\d][a-z\d-]+$/)
      assert.equal(new URL(p.page).protocol, 'https:')
      assert.match(p.sha256, /^[a-f\d]{64}$/)
      assert.ok(m.disc!.serial.includes(p.serial) && p.file.endsWith('.7z') && p.name && p.author && p.region)
      assert.ok([p.bytes, p.files, p.unpacked].every((n) => Number.isSafeInteger(n) && n > 0))
    }
  }
})

test('the downloads folder is the usual one when the system cannot name it', () => {
  const home = join('/', 'home', 'player')
  assert.equal(downloadsFolder(() => { throw new Error("Failed to get 'downloads' path") }, home), join(home, 'Downloads'))
  assert.equal(downloadsFolder(() => home, home), join(home, 'Downloads'))
  assert.equal(downloadsFolder(() => join('/', 'data', 'dl'), home), join('/', 'data', 'dl'))
})
