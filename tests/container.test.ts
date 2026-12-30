// Exercise the launcher's real jobs, store, backups and RunLog without opening Electron.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import type { GameEvent } from '../src/shared/types.ts'

registerHooks({
  resolve(name, ctx, next) {
    if (name === 'electron') {
      const mock = `export const shell = {}, app = { getAppPath: process.cwd, getPath: () => process.env.HOME, getPreferredSystemLanguages: () => ['en'] }`
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(mock) }
    }
    if (name.startsWith('@shared/')) name = new URL('../src/shared/' + name.slice(8), import.meta.url).href
    return next(/^(\.\/|file:)/.test(name) && !name.endsWith('.ts') ? name + '.ts' : name, ctx)
  }
})
const games = await import('../src/main/games.ts')
const store = await import('../src/main/store.ts')

const id = 'rac1'
let home: string, dir: string, bin: string, iso: string, card: string
let answer: boolean
let events: GameEvent[]
const read = (file: string) => readFileSync(file, 'utf8')
const log = () => read(join(home, 'calls'))
const touch = (file: string) => writeFileSync(join(home, file), '')
const git = (...args: string[]) => execFileSync('git', args, { cwd: dir }).toString().trim()
const script = (path: string, body: string) => writeFileSync(path, '#!/bin/bash\nset -eu\n' + body, { mode: 0o755 })

const tool = `
set +u
test -z "$APPDIR$APPIMAGE$LD_LIBRARY_PATH" 2>/dev/null || exit 80
echo "$0 $*" >> "$HOME/calls"
case "$1" in
  list) echo '123 | rac1-native-old | Up'
        if test -f "$HOME/exists"; then echo '456 | rac1-native | Up'; fi ;;
  create) test ! -f "$HOME/imageFailure"; touch "$HOME/exists" ;;
  enter|run) test -f "$HOME/exists"; shift 3; export INSIDE=1; exec "$@" ;;
  *) exit 99 ;;
esac`

const setup = `
import os, sys, pathlib, subprocess, time
p = pathlib.Path
home = p.home()
inside = 'INSIDE' in os.environ
args = sys.argv[1:]
def flag(name):
    return (home / name).exists()
with (home/'calls').open('a') as f:
    print('inside' if inside else 'outside', *args, file=f)
if '--check' in args:
    print('disc data')
    sys.exit(10)
if '--check-system' in args:
    sys.exit(0 if inside or flag('late') or flag('normal') else 20)
if '--container-info' in args:
    print('name rac1-native')
    if flag('late'):
        print('immutable SteamOS')
    print('image registry.example/fedora:44')
    print('packages cmake gcc-c++', '--bad' if flag('bad') else 'lib-devel')
    sys.exit()
if not inside and flag('late'):
    assert os.getenv('RAC1_LAUNCHER') == '1'
    print('distrobox enter rac1-native -- sudo dnf install -y cmake new-lib')
    print('@container rac1-native registry.example/fedora:44')
    sys.exit(1)
if inside and flag('more') and not flag('installed'):
    print('  Missing: new dependency')
    print('    sudo dnf install new-lib')
    sys.exit(1)
assert inside or flag('normal')
if '--iso' in args:
    assert args[args.index('--iso')+1] == str(home / "disc '1'.iso")
if flag('nested') and '--update' in args:
    result = subprocess.run([sys.executable, 'tools/setup.py', '--no-play'])
    assert result.returncode != 0
    (home/'rolled-back').touch()
    sys.exit(1)
if flag('fail') or flag('cancel') or flag('nested'):
    subprocess.run(['git', 'checkout', '-q', '--detach', 'new'], check=True)
    p('build/rac1-native').write_text('broken')
    if flag('cancel') or flag('nested'):
        subprocess.Popen(['bash', '-c', 'sleep 1 && touch "$HOME/orphan"'])
        print('building now', flush=True)
        time.sleep(10)
    sys.exit(1)
print('[1/1] Ready')
`

async function job(start: () => Promise<unknown>) {
  events = []
  const done = Promise.withResolvers<boolean>()
  games.onEvent((e) => {
    events.push(e)
    if (e.type === 'container') games.answerContainer(id, answer)
    if (e.type === 'log' && e.line === 'building now') void games.cancel(id)
    if (e.type === 'done') done.resolve(e.ok)
  })
  await start()
  const ok = await done.promise
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(read(card), 'save')
  if (!ok) {
    assert.equal(git('branch', '--show-current'), 'main')
    assert.equal(read(join(dir, 'source')), 'old')
    assert.match(read(join(dir, 'build/rac1-native')), /hello/)
  }
  return ok
}

describe('build container', { skip: process.platform !== 'linux', timeout: 30000 }, () => {
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "launcher 'test' "))
    dir = join(home, 'game "one"')
    bin = join(home, 'bin')
    iso = join(home, "disc '1'.iso")
    card = join(home, 'data/rac1-native/memcard/slot1')
    for (const d of [bin, join(dir, 'build'), join(dir, 'tools'), join(home, 'data/rac1-native/memcard')]) mkdirSync(d, { recursive: true })
    for (const name of ['git', 'python3', 'bash', 'sh', 'touch', 'sleep', 'setsid', 'env', 'ps', 'dirname', 'readlink']) symlinkSync('/usr/bin/' + name, join(bin, name))
    Object.assign(process.env, {
      HOME: home, PATH: bin, APPDIR: '/fake/mount', APPIMAGE: '/fake/launcher', LD_LIBRARY_PATH: '/fake/mount/lib',
      XDG_DATA_HOME: join(home, 'data'), XDG_CONFIG_HOME: join(home, 'config'), GIT_CONFIG_COUNT: '0',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.org', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.org'
    })
    delete process.env.LAUNCHER_DATA_ROOT
    store.load().games = {}
    games.loadManifests()
    store.setGameDir(id, dir)
    answer = true
    writeFileSync(card, 'save')
    writeFileSync(iso, '')
    script(join(bin, 'distrobox'), tool)
    script(join(bin, 'sudo'), `
test "$INSIDE" = 1
echo "sudo $*" >> "$HOME/calls"
test ! -f "$HOME/packagesFailure"
touch "$HOME/installed"`)
    writeFileSync(join(dir, 'tools/setup.py'), setup)
    script(join(dir, 'setup.sh'), 'exec python3 tools/setup.py "$@"')
    script(join(dir, 'build/rac1-native'), `
test "$INSIDE" = 1 && test "$PWD" = "$HOME/game \\"one\\""
echo "hello $XDG_DATA_HOME $*"
exit "\${EXIT:-0}"`)
    git('init', '-qb', 'main')
    writeFileSync(join(dir, 'source'), 'old')
    git('add', 'source')
    git('commit', '-qm', 'old')
    git('checkout', '-qb', 'new')
    writeFileSync(join(dir, 'source'), 'new')
    git('commit', '-qam', 'new')
    git('checkout', '-q', 'main')
  })
  afterEach(() => rmSync(home, { recursive: true, force: true }))

  test('install, update, Settings, host check and backups', async () => {
    assert.ok(await job(() => games.install(id, iso, dir)), JSON.stringify(events))
    assert.match(log(), /create -n rac1-native -i registry.example\/fedora:44 --yes/)
    assert.match(log(), /sudo -n dnf install -y cmake gcc-c\+\+ lib-devel/)
    assert.equal(JSON.parse(read(join(home, 'launcher.json'))).games.rac1.container, 'distrobox')
    assert.ok(await job(() => games.update(id)))
    assert.ok(!events.some((e) => e.type === 'container'))
    assert.match(log(), /inside --update/)
    assert.equal(readdirSync(join(home, 'backups/rac1')).length, 2)
    assert.ok(await job(() => games.action(id, 'force')))
    assert.match(log(), /inside .*--force/)
    assert.deepEqual((await games.checkUpdates(id)).rebuildDue, ['disc data'])
    assert.match(log(), /outside --check\n/)
  })

  test('the incoming setup requests a box and packages, update rolls back and returns 1', async () => {
    touch('late')
    assert.ok(await job(() => games.update(id)))
    assert.match(log(), /outside --update[\s\S]+sudo -n dnf install -y .*new-lib[\s\S]+inside --update/)
  })

  test('a new requirement inside an existing container retries the same update once', async () => {
    touch('exists')
    touch('more')
    assert.ok(await job(() => games.update(id)))
    assert.match(log(), /inside --update[\s\S]+sudo -n dnf install -y .*new-lib[\s\S]+inside --update/)
  })

  test('fresh install clones on the host before asking the downloaded setup', async () => {
    git('add', 'setup.sh', 'tools/setup.py')
    git('commit', '-qm', 'setup')
    games.manifest(id).repo = dir
    const target = join(home, 'new game')
    assert.ok(await job(() => games.install(id, iso, target)))
    assert.equal(store.gameDir(id), target)
    assert.ok(existsSync(join(target, 'play-in-container.sh')))
    assert.match(log(), /inside --iso/)
  })

  test('cancelling the rebuild leaves its parent free to roll back', async () => {
    touch('nested')
    assert.equal(await job(() => games.update(id)), false)
    assert.ok(existsSync(join(home, 'rolled-back')))
  })

  test('a failed reinstall puts the program and checkout back', async () => {
    touch('fail')
    git('tag', 'v1.0.0', 'new')
    assert.equal(await job(() => games.install(id, iso, dir)), false)
    assert.match(log(), /inside --iso/)
  })

  for (const failure of ['decline', 'noTool', 'imageFailure', 'packagesFailure', 'bad', 'fail', 'cancel']) {
    test(failure + ' keeps the program, checkout and saves', async () => {
      touch(failure)
      if (failure === 'decline') answer = false
      if (failure === 'noTool') rmSync(join(bin, 'distrobox'))
      assert.equal(await job(() => games.update(id)), false)
      if (failure !== 'fail' && failure !== 'cancel') {
        assert.equal(store.container(id), undefined)
        assert.doesNotMatch(log(), /inside --update/)
      } else assert.match(log(), /inside --update/)
      if (failure === 'cancel') {
        assert.match(JSON.stringify(events.at(-1)), /cancelled/)
        await new Promise((resolve) => setTimeout(resolve, 1200))
        assert.ok(!existsSync(join(home, 'orphan')))
      }
    })
  }

  test('old container, Play, Steam script, logs, normal closes and a crash', async () => {
    touch('exists')
    const exe = (await games.exePath(id))!
    assert.equal(exe, join(dir, 'play-in-container.sh'))
    assert.doesNotMatch(log(), /create|sudo/)
    const steam = execFileSync(exe, ["arg's path"], { env: { HOME: home, PATH: bin } })
    assert.match(steam.toString(), /hello .*arg's path/)
    for (const rc of [0, 143, 42]) {
      process.env.EXIT = String(rc)
      events = []
      games.onEvent((e) => events.push(e))
      const ended = Promise.withResolvers<void>()
      await games.launch(id, ended.resolve)
      await ended.promise
      const end = events.at(-1)
      assert.ok(end?.type === 'running' && !end.running)
      assert.equal(end.code, rc)
      assert.equal(!!end.crash, rc === 42)
      assert.ok(read(join(home, 'rac1.log')).includes('hello ' + join(home, 'data')))
      if (rc === 42) assert.match(end.crash!.tail.join(' '), /hello/)
    }
    delete process.env.EXIT
    rmSync(join(home, 'exists'))
    answer = false
    assert.equal(await job(() => games.update(id)), false)
    assert.match(JSON.stringify(events), /gone/)
    assert.doesNotMatch(log(), /create -n/)
    answer = true
    assert.ok(await job(() => games.update(id)))
    assert.match(JSON.stringify(events), /gone/)
    assert.match(log(), /create -n/)
  })

  test('reuse an old launcher toolbox even when the host probe succeeds', async () => {
    touch('normal')
    touch('exists')
    script(join(bin, 'toolbox'), tool)
    const folder = join(home, 'config/rac1-native')
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'launcher.txt'), 'game_dir ' + dir + '\r\ncontainer toolbox\r\n')
    assert.ok(await job(() => games.update(id)))
    assert.match(log(), /toolbox run -c rac1-native/)
    assert.doesNotMatch(log(), /create|sudo/)
  })

  test('toolbox fallback', async () => {
    rmSync(join(bin, 'distrobox'))
    script(join(bin, 'toolbox'), tool)
    assert.ok(await job(() => games.update(id)))
    assert.match(log(), /toolbox create -y -i registry.example\/fedora:44 rac1-native/)
    assert.match(log(), /toolbox run -c rac1-native/)
  })

  test('normal Linux stays on the host', async () => {
    touch('normal')
    assert.ok(await job(() => games.update(id)))
    assert.match(log(), /outside --update/)
    assert.doesNotMatch(log(), /distrobox/)
    assert.equal(await games.exePath(id), join(dir, 'build/rac1-native'))
  })
})
