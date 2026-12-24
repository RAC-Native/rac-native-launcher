// shared/folder.ts: the folders the games cannot be built in on Windows.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { badFolderChar } from '../src/shared/folder.ts'

test('a character the build cannot work with', () => {
  for (const [dir, bad] of [['D:\\R&C (test)', '&'], ['D:\\a^b', '^'], ['D:\\a; b', ';'], ['D:\\a [b]', '['], ['C:\\Users\\José\\RAC-Native', 'é'], ['D:\\a(b)', '('], ['D:\\a,b', ','], ['D:\\a=b', '=']])
    assert.equal(badFolderChar(dir), bad, dir)
})

test('the folders that work', () => {
  for (const dir of ['C:\\Games\\rac1-native', 'C:\\Program Files (x86)\\rac1', "C:\\Users\\Dan O'Neil", "C:\\Users\\O'Neil", 'D:\\a, b', 'D:\\100%!', 'D:\\a]b', 'D:\\a#b+c@d'])
    assert.equal(badFolderChar(dir), undefined, dir)
})
