import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { crc32 } from 'node:zlib'
import { discCode, packChoice, textureName } from '../src/main/packs.ts'
import { readsPacks } from '../src/shared/settings.ts'

let dir: string
const image = '0123456789abcdef-00005555-r17x17-00001e13.PNG'
const other = '# test\nMy mod on-code\npcsx2/Other off\n'
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'É prova '))
  await writeFile(join(dir, 'mods.txt'), other)
})
afterEach(async () => rm(dir, { recursive: true, force: true }))

function zip(name: string): Buffer {
  const file = Buffer.from(name)
  const data = Buffer.from('synthetic')
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20, 4)
  header.writeUInt32LE(crc32(data), 14)
  header.writeUInt32LE(data.length, 18)
  header.writeUInt32LE(data.length, 22)
  header.writeUInt16LE(file.length, 26)
  const entry = Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50)
  header.copy(entry, 6, 4)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(entry.length + file.length, 12)
  end.writeUInt32LE(header.length + file.length + data.length, 16)
  return Buffer.concat([header, file, data, entry, file, end])
}

test('recognizes disc codes and current and legacy texture names', () => {
  assert.equal(discCode('scus_971.99'), 'SCUS-97199')
  for (const n of [image, '1-1.dds', 'f-r0017000600210008-00001e13.png']) assert.ok(textureName(n))
  for (const n of ['logo.png', 'b-1-mip1.png', 'a-r65536x1-1.dds', 'a-rffff0001-1.png']) assert.ok(!textureName(n))
})

test('the Textures page needs both the game and its engine to read packs', () => {
  assert.deepEqual([[], ['texture_packs'], ['pcsx2@'], ['pcsx2@', 'texture_packs']].map(readsPacks), [false, false, false, true])
})

test('one file, accents, spaces, shared choices, missing folder and non-destructive removal', async () => {
  const path = join(dir, 'Pack très joli', 'sCeS-50916')
  const folder = join(path, 'REPLACEMENTS')
  await mkdir(folder, { recursive: true })
  const file = join(dir, 'mods.txt')
  const choose = () => packChoice(dir, 'rac1', 'SCUS-97199', { kind: 'pick', path })
  assert.equal((await choose()).error, 'empty')
  await writeFile(join(folder, image), 'synthetic')
  const p = await choose()
  assert.equal(p.enabled, true)
  assert.equal(p.serial, 'SCES-50916')
  assert.notEqual(p.serial, p.installed)
  assert.equal(await readFile(file, 'utf8'), other + 'pcsx2@' + path + ' on\n')
  await writeFile(file, other + 'pcsx2@' + path + ' off\n')
  assert.equal((await packChoice(dir, 'rac1', '', { kind: 'read' })).enabled, false)
  assert.equal((await packChoice(dir, 'rac1', '', { kind: 'enable' })).enabled, true)
  assert.equal((await packChoice(dir, 'rac1', '', { kind: 'disable' })).enabled, false)
  await rename(path, path + ' moved')
  assert.equal((await packChoice(dir, 'rac1', '', { kind: 'read' })).error, 'missing')
  await packChoice(dir, 'rac1', '', { kind: 'remove' })
  assert.equal(await readFile(file, 'utf8'), other)
  assert.equal(await readFile(join(path + ' moved', 'REPLACEMENTS', image), 'utf8'), 'synthetic')
})

test('all games accept matching archives and reject wrong games, unrecognized names, empty and damaged archives', async () => {
  for (const [game, serial] of [['rac1','SCUS-97199'],['rac2','SCUS-97268'],['rac3','SCUS-97353'],['deadlocked','SCUS-97465']]) {
    const path = join(dir, serial + '.ZiP')
    const pick = () => packChoice(dir, game, serial, { kind: 'pick', path })
    await writeFile(path, zip('art/' + image))
    assert.equal((await pick()).enabled, true)
    const previous = await readFile(join(dir, 'mods.txt'), 'utf8')
    const wrong = await packChoice(dir, game === 'rac1' ? 'rac2' : 'rac1', '', { kind: 'pick', path })
    assert.equal(wrong.error, 'wrong')
    assert.equal(wrong.owner, game)
    assert.equal((await packChoice(dir, game, serial, { kind: 'pick', path: path + '.txt' })).error, 'name')
    await writeFile(path, zip('dumps/' + image))
    assert.equal((await pick()).error, 'empty')
    await writeFile(path, 'not a zip')
    assert.equal((await pick()).error, 'zip')
    const damaged = zip(image)
    damaged[30 + image.length] ^= 1
    await writeFile(path, damaged)
    assert.equal((await pick()).error, 'zip')
    assert.equal(await readFile(join(dir, 'mods.txt'), 'utf8'), previous)
  }
})
