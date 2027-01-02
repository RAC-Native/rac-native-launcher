// main/cmdline.ts: what cmd.exe gets (and, on Windows, what a batch file makes of it).
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { cmdArgs, isCmd } from '../src/main/cmdline.ts'

test('plain arguments as they are, the others in quotes', () => {
  assert.deepEqual(cmdArgs(['/d', '/c', '.\\setup.cmd', '--no-play', 'D:\\Games\\rac1.iso']), ['/d', '/c', '.\\setup.cmd', '--no-play', 'D:\\Games\\rac1.iso'])
  assert.deepEqual(cmdArgs(['D:\\Ratchet_&_Clank_(USA).iso', 'D:\\My Games\\', '', 'D:\\Olé.iso']), ['"D:\\Ratchet_&_Clank_(USA).iso"', '"D:\\My Games\\\\"', '""', '"D:\\Olé.iso"'])
  assert.ok(isCmd('cmd.exe') && !isCmd('bash'))
})

test('a batch file passes them on whole', { skip: process.platform !== 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'launcher & cmd-'))
  try {
    writeFileSync(join(dir, 'show.js'), 'console.log(JSON.stringify(process.argv.slice(2)))')
    writeFileSync(join(dir, 'setup.cmd'), `@"${process.execPath}" "%~dp0show.js" %*\r\n`)
    const want = ['--iso', 'D:\\Ratchet_&_Clank_(USA).iso', 'D:\\a^b.iso', 'D:\\My Games\\x.iso', '--no-play']
    const r = spawnSync('cmd.exe', cmdArgs(['/d', '/c', '.\\setup.cmd', ...want]), { cwd: dir, windowsVerbatimArguments: true, encoding: 'utf8' })
    assert.deepEqual(JSON.parse(r.stdout), want)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
