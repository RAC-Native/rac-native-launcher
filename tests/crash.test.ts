// main/crash.ts: which ends of a game the launcher's panel is shown for.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crashOf } from '../src/main/crash.ts'

const REPORT = ['[fatal] Ratchet & Clank 0.9.3: the game stopped', 'What: SIGSEGV', 'End of the report.', '[fatal] the report: /home/a/crash-reports/rac1-crash-20261225-014848.txt']
const WINDOW = "[fatal] the message: in a window of the game's own"

test('a crash without a report, as in the older versions: the panel', () => {
  assert.deepEqual(crashOf(null, 'SIGSEGV', ['[fatal] SIGSEGV']), { code: null, signal: 'SIGSEGV', tail: ['[fatal] SIGSEGV'] })
  assert.deepEqual(crashOf(3, null, []), { code: 3, signal: null, tail: [] })
})

test('the game has shown its own message: no panel', () => {
  assert.equal(crashOf(null, 'SIGSEGV', [...REPORT, WINDOW]), undefined)
  assert.equal(crashOf(3, null, [...REPORT, WINDOW, 'a last line of another thread']), undefined)
})

test('a report and no message: the panel', () => {
  assert.equal(crashOf(null, 'SIGABRT', REPORT)?.signal, 'SIGABRT')
})

test('a close the player asked for is no crash', () => {
  for (const [code, signal] of [[0, null], [null, 'SIGTERM'], [null, 'SIGHUP'], [130, null], [143, null]] as const) assert.equal(crashOf(code, signal, []), undefined)
})
