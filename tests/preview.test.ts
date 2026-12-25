// shared/preview.ts and the manifests: a port that is not open to players yet.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { asksPreview, asPlayersSee } from '../src/shared/preview.ts'
import type { GameManifest } from '../src/shared/types.ts'

const dir = join(import.meta.dirname, '..', 'games')
const games = readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as GameManifest)

test('Deadlocked is a preview until its repository is public', () => {
  const m = games.find((g) => g.id === 'deadlocked')
  assert.equal(m?.preview, true)
  const seen = asPlayersSee(m)
  assert.equal(seen.status, 'planned')
  for (const k of ['repo', 'project', 'disc', 'setup', 'exe', 'settings', 'actions', 'preview'] as const) assert.equal(seen[k], undefined, k)
  assert.equal(seen.planets.length, m.planets.length)
})

test('who asks for a preview', () => {
  assert.equal(asksPreview('deadlocked', undefined, undefined), false)
  assert.equal(asksPreview('deadlocked', '', false), false)
  assert.equal(asksPreview('deadlocked', 'rac5', 'true'), false)
  assert.equal(asksPreview('deadlocked', 'rac5, deadlocked', undefined), true)
  assert.equal(asksPreview('deadlocked', undefined, true), true)
})

test('every game that can be installed says how', () => {
  for (const g of games.filter((x) => x.status === 'available'))
    for (const k of ['project', 'repo', 'branch', 'disc', 'setup', 'setupArgs', 'updateArgs', 'check', 'exe', 'isoFile', 'saves', 'diskGB'] as const)
      assert.notEqual(g[k], undefined, `${g.id}: ${k}`)
})
