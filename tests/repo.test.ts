// main/repo.ts on small repositories made here: a game with main and dev (no engine) and native/1.0 (engine/ a submodule).
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import { hasSubmodules, moveBack, moveTo, place, SUBMODULES, type Run } from '../src/main/repo.ts'

const LINE = 'native/1.0'
const env = {
  ...process.env,
  // (nothing of this machine's git configuration, and submodules from local folders allowed)
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'protocol.file.allow',
  GIT_CONFIG_VALUE_0: 'always',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com'
}
const run: Run = (cmd, args, cwd) =>
  new Promise((done) => execFile(cmd, args, { cwd, env }, (e, out) => done({ code: e ? 1 : 0, out: String(out) })))

const dirs: string[] = []
let top = ''
let clone = ''
const git = (dir: string, ...args: string[]): string => execFileSync('git', args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
const commit = (dir: string, file: string, text: string): string => {
  writeFileSync(join(dir, file), text)
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', text)
  return git(dir, 'rev-parse', 'HEAD')
}
const engineText = (): string => readFileSync(join(clone, 'engine', 'e.txt'), 'utf8')
const sync = async (): Promise<void> => assert.equal((await run(SUBMODULES[0], SUBMODULES.slice(1), clone)).code, 0)

/** origin's line with a new engine commit pinned. */
function newEngine(text: string): void {
  const sha = commit(join(top, 'engine'), 'e.txt', text)
  git(join(top, 'game'), 'checkout', '-q', LINE)
  git(join(top, 'game', 'engine'), 'fetch', '-q', 'origin')
  git(join(top, 'game', 'engine'), 'checkout', '-q', sha)
  commit(join(top, 'game'), 'g.txt', `game with ${text}`)
}

beforeEach(() => {
  top = mkdtempSync(join(tmpdir(), 'launcher-repo-'))
  dirs.push(top)
  for (const d of ['engine', 'game']) git(top, 'init', '-q', '-b', 'main', d)
  commit(join(top, 'engine'), 'e.txt', 'engine 1')
  commit(join(top, 'game'), 'g.txt', 'port')
  git(join(top, 'game'), 'tag', 'v0.1.0')
  git(join(top, 'game'), 'branch', 'dev')
  git(join(top, 'game'), 'checkout', '-q', '-b', LINE)
  git(join(top, 'game'), 'submodule', 'add', '-q', '../engine', 'engine')
  commit(join(top, 'game'), 'g.txt', 'game with engine 1')
  clone = join(top, 'clone')
  git(top, 'clone', '-q', '--branch', 'main', join(top, 'game'), clone)
})
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true, maxRetries: 5 })))

test('from the port to the line, back, and to the line again', async () => {
  git(clone, 'checkout', '-q', 'v0.1.0') // (a Stable install: the release's tag)
  assert.equal((await moveTo(run, clone, LINE)).ok, true)
  assert.ok(hasSubmodules(clone))
  await sync()
  assert.equal(engineText(), 'engine 1')
  assert.equal((await moveTo(run, clone, 'main')).ok, true)
  assert.equal((await place(run, clone)).branch, 'main')
  assert.ok(!hasSubmodules(clone))
  assert.equal((await moveTo(run, clone, LINE)).ok, true)
  await sync()
  assert.equal(git(clone, 'status', '--porcelain'), '')
})

test('a new engine, a failed update put back, and the update again', async () => {
  await moveTo(run, clone, LINE)
  await sync()
  newEngine('engine 2')
  const r = await moveTo(run, clone, LINE)
  assert.ok(r.ok)
  await sync()
  assert.equal(engineText(), 'engine 2')
  assert.ok(await moveBack(run, clone, r.from))
  await sync()
  assert.equal(engineText(), 'engine 1')
  assert.equal(git(clone, 'status', '--porcelain'), '')
  assert.ok((await moveTo(run, clone, LINE)).ok)
  await sync()
  assert.equal(engineText(), 'engine 2')
})

test('an update stopped before the engine does not block the next one', async () => {
  await moveTo(run, clone, LINE)
  await sync()
  newEngine('engine 2')
  assert.ok((await moveTo(run, clone, LINE)).ok)
  assert.equal(engineText(), 'engine 1') // (the engine not brought along: git sees it as modified)
  newEngine('engine 3')
  assert.ok((await moveTo(run, clone, LINE)).ok)
  await sync()
  assert.equal(engineText(), 'engine 3')
})

test('a clone made with --single-branch reaches the line', async () => {
  clone = join(top, 'single')
  git(top, 'clone', '-q', '--single-branch', '--branch', 'main', join(top, 'game'), clone)
  assert.ok((await moveTo(run, clone, LINE)).ok)
  await sync()
  assert.ok(existsSync(join(clone, 'engine', 'e.txt')))
})

test('edited files and commits of the player are never overwritten', async () => {
  writeFileSync(join(clone, 'g.txt'), 'edited')
  assert.deepEqual(await moveTo(run, clone, LINE), { ok: false, why: 'changes' })
  assert.equal(readFileSync(join(clone, 'g.txt'), 'utf8'), 'edited')
  const mine = commit(clone, 'g.txt', 'my commit')
  assert.deepEqual(await moveTo(run, clone, LINE), { ok: false, why: 'commits' })
  // on the line's own local branch, while something published is checked out
  git(clone, 'branch', LINE, mine)
  git(clone, 'checkout', '-q', 'v0.1.0')
  assert.deepEqual(await moveTo(run, clone, LINE), { ok: false, why: 'commits' })
  assert.equal(git(clone, 'rev-parse', LINE), mine)
})

test('no connection: nothing changes', async () => {
  const before = await place(run, clone)
  git(clone, 'remote', 'set-url', 'origin', join(top, 'nowhere'))
  assert.deepEqual(await moveTo(run, clone, LINE), { ok: false, why: 'offline' })
  assert.deepEqual(await place(run, clone), before)
})
