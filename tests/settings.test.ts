// shared/settings.ts and games/rac1.json: the rows a version of the game does not know are not shown.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { knownSettings, settingIndex } from '../src/shared/settings.ts'
import type { GameManifest } from '../src/shared/types.ts'

const rac1 = JSON.parse(readFileSync(new URL('../games/rac1.json', import.meta.url), 'utf8')) as GameManifest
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

test('Dynamic Shadows: Full is not offered', () => {
  assert.deepEqual(row('dynamic_shadows', ['"pixel_lighting"', '"ratchet_fur"', '"d3d12"'])?.values, ['Off', 'On'])
})
