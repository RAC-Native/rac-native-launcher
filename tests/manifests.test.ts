// games/*.json: every row and action is whole, and its names have their translations.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { grouped, isAddress, joinAddress, knownAction, knownActions, knownSettings, settingIndex, settingText, splitAddress } from '../src/shared/settings.ts'
import type { GameManifest } from '../src/shared/types.ts'

const dir = new URL('../games/', import.meta.url)
const manifests = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as GameManifest)
const rac3 = manifests.find((m) => m.id === 'rac3')!
const rac2 = manifests.find((m) => m.id === 'rac2')!
const row = (m: GameManifest, key: string) => m.settings!.find((d) => d.key === key)!

for (const m of manifests) {
  test(`${m.id}: each row stores a value of its own for each one shown, and its default is one of them`, () => {
    const keys = (m.settings ?? []).map((d) => d.key)
    assert.equal(new Set(keys).size, keys.length, 'a key twice')
    for (const d of m.settings ?? []) {
      assert.ok(d.default >= 0 && d.default < d.values.length, `${d.key}: default`)
      if (d.stored) assert.equal(d.stored.length, d.values.length, `${d.key}: stored`)
      const texts = d.values.map((_, i) => settingText(d, i))
      assert.equal(new Set(texts).size, texts.length, `${d.key}: a stored value twice`)
      texts.forEach((t, i) => assert.equal(settingIndex(d, t), i, `${d.key}: ${t}`))
      for (const k of ['runArgs', 'setupArgs', 'updateArgs', 'branch', 'releases', 'vars'] as const) {
        const list = d[k]
        if (list) assert.equal(list.length, d.values.length, `${d.key}: ${k}`)
      }
      if (d.file && d.file !== 'launcher') assert.ok(m.settingsFiles?.[d.file], `${d.key}: ${d.file} is not in settingsFiles`)
    }
  })

  test(`${m.id}: the rows' and actions' names and helps are in Italian`, () => {
    const it = m.l10n?.it ?? {}
    for (const d of [...(m.settings ?? []), ...(m.actions ?? [])]) {
      for (const t of [d.label, d.page, d.help, ...(d.group ? [d.group] : []), ...('exits' in d ? Object.values(d.exits ?? {}) : [])]) assert.ok(t in it, `${d.key}: ${t}`)
    }
  })
}

test("rac3: the rows' defaults are the game's (a missing line is written with them)", () => {
  // rac3-native-game src/enhance/graphics.h and advanced.h
  const own: Record<string, string> = {
    renderer: 'auto', display: '0', window: '960 720', vsync: '1', fps_cap: '60', render_scale: '0', aspect: '0', fit: '0', hud: '0',
    fov: '100', lod: '0', texture_detail: '1', hd_menus: '1', graphics: '0', lighting_quality: '2', shadow_strength: '70',
    shadow_distance: '3', dynamic_shadows: '1', secondary_lights: '2', ambient_occlusion: '9', ao_intensity: '75',
    sun_rays_quality: '1', ambient_particles: '2', audio_channels: '2', audio_mix: '0', voice_language: 'same', skip_intro: '0',
    fades: '1', focus_pause: '0', corrected_texts: '0', game_speed: '100', fxaa: '0',
  }
  for (const [key, text] of Object.entries(own)) assert.equal(settingText(row(rac3, key), row(rac3, key).default), text, key)
})

test('rac2: Vibration keeps the values of the files there are', () => {
  const d = row(rac2, 'vibration')
  assert.deepEqual(['0', 'low', '1', undefined].map((t) => d.values[settingIndex(d, t)]), ['Off', 'Low', 'High', 'High'])
})

test('rac1: the Wii U page shows only when the installed version can write a card, and its placeholders are known', () => {
  const m = manifests.find((g) => g.id === 'rac1')!
  const onPage = (knows: string[]) => [...knownSettings(m.settings!, knows), ...knownActions(m.actions!, knows)].filter((d) => d.group === 'Wii U').map((d) => d.key)
  assert.deepEqual(onPage([]), [])
  assert.deepEqual(onPage(['--keep-aside']), ['wiiu_movies', 'wiiu_card', 'wiiu_card_aside'])
  const vars = new Set(['iso', 'dir', 'picked', ...m.settings!.filter((d) => d.vars).map((d) => d.key)])
  for (const a of m.actions!) for (const arg of a.args ?? []) for (const [, k] of arg.matchAll(/\{(\w+)\}/g)) assert.ok(vars.has(k), `${a.key}: {${k}}`)
})

for (const id of ['rac1', 'rac2', 'rac3']) {
  test(`${id}: the PS5 rows show only when the installed version can build for it, in every language`, () => {
    const m = manifests.find((g) => g.id === id)!
    const onPage = (knows: string[]) => knownActions(m.actions!, knows).filter((d) => d.group === 'PS5')
    assert.deepEqual(onPage([]), [])
    assert.deepEqual(onPage(['--ps5']).map((a) => a.key), ['ps5_send', 'ps5_files'])
    for (const a of onPage(['--ps5'])) for (const t of [a.label, a.page, a.help, a.button!, ...Object.values(a.exits!)]) for (const l of ['it', 'fr', 'es', 'de']) assert.ok(m.l10n?.[l]?.[t], `${l}: ${t}`)
  })
}

test('an action the installed version does not know is left out, or shown off when it has words for it', () => {
  const a = { key: 'x', label: 'x', page: 'x', help: 'x', needs: { file: 'f', text: 'new' } }
  assert.deepEqual(knownActions([a, { ...a, missing: 'why' }], []).map((x) => x.missing), ['why'])
  assert.deepEqual([knownAction(a, []), knownAction(a, ['new'])], [false, true])
})

test("a console's address: never an option for the setup", () => {
  for (const s of ['192.168.1.20', 'ps5.local', '192.168.1.20:1337', '192.168.1.20/data/homebrew/PPSA99402', '10.0.0.2:2121/mnt/usb0/a b']) assert.ok(isAddress(s), s)
  for (const s of ['', '-x', '--out', '192.168.1.20:', '192.168.1.20:0', '192.168.1.20:70000', '192.168.1.20 --force', 'ftp://192.168.1.20', '192.168.1.20/a\nb']) assert.ok(!isAddress(s), s)
})

test("a console's address and port: two fields and one address", () => {
  assert.equal(joinAddress(' 192.168.1.20 ', '1337'), '192.168.1.20:1337')
  assert.equal(joinAddress('192.168.1.20/data/x', '1337'), '192.168.1.20:1337/data/x')
  assert.equal(joinAddress('192.168.1.20:2122', '2121'), '192.168.1.20:2122')
  assert.equal(joinAddress('192.168.1.20', ''), '192.168.1.20')
  assert.deepEqual(splitAddress('192.168.1.20:1337/data/x'), { host: '192.168.1.20/data/x', port: '1337' })
  assert.deepEqual(splitAddress(''), { host: '', port: '' })
})

test('the consoles are one page, each under its own heading', () => {
  for (const m of manifests) {
    const rows = [...(m.settings ?? []), ...(m.actions ?? [])]
    for (const r of rows) assert.equal(r.page === 'Consoles', !!r.group, `${m.id} ${r.key}`)
  }
  const m = manifests.find((g) => g.id === 'rac1')!
  const on = <T extends { page: string }>(rows: T[]): T[] => rows.filter((r) => r.page === 'Consoles')
  assert.deepEqual(grouped(on(m.settings!), on(m.actions!)).map((h) => [h.group, h.defs.length, h.acts.length]), [['PS5', 0, 2], ['Wii U', 1, 2]])
})
