// shared/version.ts: the launcher's own versions compared.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newer } from '../src/shared/version.ts'

test('versions in order, each newer than the ones before it', () => {
  const order = ['0.1.0-alpha', '0.1.0-beta', '0.1.0-beta.1', '0.1.0-beta.4', '0.1.0-beta.10', '0.1.0', '0.1.1-beta.1', '0.1.1', '0.2.0', '0.10.0', '1.0.0']
  order.forEach((a, i) => order.forEach((b, j) => assert.equal(newer(a, b), i > j, `${a} newer than ${b}`)))
})

test('a leading v and a build do not count', () => {
  assert.equal(newer('v0.1.0', '0.1.0'), false)
  assert.equal(newer('0.1.0+5', '0.1.0'), false)
  assert.equal(newer('v0.1.0', '0.1.0-beta.4'), true)
})
