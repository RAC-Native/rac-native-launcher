// shared/settings.ts, games/rac1.json and games/rac3.json: the rows a version of the game does not know are not shown.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { knownSettings, settingIndex } from '../src/shared/settings.ts'
import type { GameManifest } from '../src/shared/types.ts'

const rac1 = JSON.parse(readFileSync(new URL('../games/rac1.json', import.meta.url), 'utf8')) as GameManifest
const rac3 = JSON.parse(readFileSync(new URL('../games/rac3.json', import.meta.url), 'utf8')) as GameManifest
const row = (key: string, knows?: string[]) => knownSettings(rac1.settings ?? [], knows).find((d) => d.key === key)

test('a version without the new settings, or no version yet: the rows before them', () => {
  for (const knows of [undefined, [], ['']]) {
    assert.equal(row('pixel_lighting', knows), undefined)
    assert.equal(row('ratchet_fur', knows), undefined)
    assert.deepEqual(row('renderer', knows)?.values, ['Auto', 'Vulkan', 'OpenGL'])
  }
})

test('each row shows with the version that knows it', () => {
  assert.ok(row('pixel_lighting', ['"pixel_lighting"']))
  assert.equal(row('ratchet_fur', ['"pixel_lighting"']), undefined)
  const renderer = row('renderer', ['"d3d12"'])!
  assert.equal(settingIndex(renderer, 'd3d12'), 3)
  assert.equal(renderer.values.length, renderer.stored!.length)
  assert.equal(settingIndex(row('renderer')!, 'd3d12'), 0)
})

test('Pause on Focus Loss and Game Speed: as the game writes them, and only with the version that has them', () => {
  assert.equal(row('focus_pause', ['"pixel_lighting"']), undefined)
  assert.equal(row('game_speed', ['"focus_pause"']), undefined)
  assert.deepEqual(row('focus_pause', ['"focus_pause"'])?.values, ['Off', 'On'])
  const speed = row('game_speed', ['"game_speed"'])!
  assert.deepEqual(speed.stored, ['100', '90', '80', '70', '60', '50'])
  assert.equal(settingIndex(speed, '50'), 5)
  assert.equal(speed.stored![speed.default], '100')
})

test('rac3: Game Speed and Anti-Aliasing, each only with the version that has it', () => {
  const find = (key: string, knows?: string[]) => knownSettings(rac3.settings ?? [], knows).find((d) => d.key === key)
  for (const key of ['game_speed', 'fxaa']) {
    assert.equal(find(key), undefined)
    assert.equal(find(key, ['"focus_pause"']), undefined)
    assert.equal(find(key, [`"${key}"`])?.default, 0)
  }
  assert.deepEqual(find('game_speed', ['"game_speed"'])?.stored, ['100', '90', '80', '70', '60', '50'])
})

test('Game Speed over x1.00: before x1.00, as in the game, and only with the version that has it', () => {
  const old = row('game_speed', ['"game_speed"'])!
  assert.equal(settingIndex(old, '120'), old.default) // (that version reads it as x1.00)
  const speed = row('game_speed', ['"game_speed"', 'SPEEDS[] = {120, 110,'])!
  assert.deepEqual(speed.stored, ['120', '110', '100', '90', '80', '70', '60', '50'])
  assert.deepEqual(speed.values.slice(0, 3), ['x1.20', 'x1.10', 'x1.00'])
  assert.equal(speed.stored![speed.default], '100')
  assert.equal(settingIndex(speed, undefined), 2)
})

test('Anti-Aliasing: only with the version that has it', () => {
  assert.equal(row('fxaa', ['"game_speed"']), undefined)
  assert.deepEqual(row('fxaa', ['"fxaa"'])?.values, ['Off', 'FXAA'])
})

test('Dynamic Shadows: Full is not offered', () => {
  assert.deepEqual(row('dynamic_shadows', ['"pixel_lighting"', '"ratchet_fur"', '"d3d12"'])?.values, ['Off', 'On'])
})

test('Render Resolution: the same values in every game, x1.00 at first; Original in RAC1 and RAC2 with the version that has it', () => {
  const all = ['Original', 'x0.50', 'x0.75', 'x1.00', 'x1.25', 'x1.50', 'x1.75', 'x2.00']
  for (const [id, text] of [
    ['rac1', 'SCALES = ::rac::settings::kRenderScales'],
    ['rac2', 'kRenderScales = rac::settings::kRenderScales'],
    ['rac3', ''],
  ]) {
    const defs = (JSON.parse(readFileSync(new URL(`../games/${id}.json`, import.meta.url), 'utf8')) as GameManifest).settings ?? []
    const scale = (knows: string[]) => knownSettings(defs, knows).find((d) => d.key === 'render_scale')!
    assert.deepEqual(scale([text]).values, all, id)
    assert.equal(scale([text]).stored![scale([text]).default], '100', id)
    if (text) assert.deepEqual(scale([]).values, all.slice(1), id)
    assert.equal(scale([]).stored![scale([]).default], '100', id)
  }
})
