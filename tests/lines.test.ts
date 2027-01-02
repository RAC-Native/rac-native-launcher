// main/lines.ts: a game's settings file changed by the launcher.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { changeValues, readValues } from '../src/main/lines.ts'

let dir = ''
let file = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'launcher-lines-'))
  file = join(dir, 'options.txt')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('the lines not changed stay as they are, a new key goes at the end', async () => {
  writeFileSync(file, 'monitor My Screen\r\nwindow 960 720\r\nvsync 1\r\n\r\n')
  await changeValues(file, ' ', () => ({ window: '1280 720', fov: '100' }))
  assert.equal(readFileSync(file, 'utf8'), 'monitor My Screen\nwindow 1280 720\nvsync 1\nfov 100\n')
  assert.deepEqual(await readValues(file, ' '), { monitor: 'My Screen', window: '1280 720', vsync: '1', fov: '100' })
})

test('a new file, in a folder not there yet', async () => {
  file = join(dir, 'a', 'b', 'settings.ini')
  await changeValues(file, '=', (have) => (assert.deepEqual(have, {}), { x: '1' }))
  assert.equal(readFileSync(file, 'utf8'), 'x=1\n')
})

test('many changes at once: every one is kept, the last value of a key wins', async () => {
  for (let n = 0; n < 20; n++) {
    writeFileSync(file, 'monitor My Screen\nfov 100\nvsync 1\n')
    const all = ['75', '80', '85', '90', '95'].map((v) => changeValues(file, ' ', () => ({ fov: v })))
    await Promise.all([...all, changeValues(file, ' ', () => ({ vsync: '0' })), changeValues(file, ' ', () => ({ lod: '2' }))])
    assert.equal(readFileSync(file, 'utf8'), 'monitor My Screen\nfov 95\nvsync 0\nlod 2\n')
  }
  assert.deepEqual(readdirSync(dir), ['options.txt'])
})

test('a file that cannot be read is an error, not an empty file; the next change still runs', async () => {
  mkdirSync(file) // (a folder in its place: reading it fails, on every system)
  await assert.rejects(readValues(file, ' '))
  await assert.rejects(changeValues(file, ' ', () => ({ a: '1' })))
  rmSync(file, { recursive: true })
  await changeValues(file, ' ', () => ({ a: '2' }))
  assert.equal(readFileSync(file, 'utf8'), 'a 2\n')
})
