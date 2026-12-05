/**
 * Tests for `manifest.ts`. The module exists because a judgment written five times is
 * five judgments: "a declared path stays inside the repository" lived in five gates, and
 * every copy let `C:/x` through to `resolve()`, which reads it as `C:\x` — outside the
 * repository. So each rule is shown green once and red once, and the red half covers the
 * absolute forms a hand-written manifest actually carries.
 *
 * Run with: node --test skills/dsh-project-harness/scripts/manifest.spec.ts
 */

import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { describe, test } from 'node:test'
import { insideRoot, parseManifestObject, relativePath } from './manifest.ts'

const FIELDS = ['scan'] as const

describe('the declaration shape', () => {
  test('reads a declaration and rejects a field the gate does not know', () => {
    assert.deepEqual(parseManifestObject('{"scan":["src"]}', FIELDS), { record: { scan: ['src'] } })
    assert.match(parseManifestObject('{"scan":["src"],"skan":[]}', FIELDS).error ?? '', /unknown field "skan"/)
  })

  test('treats an empty object as declaring nothing, not as an error', () => {
    assert.deepEqual(parseManifestObject('{}', FIELDS), { empty: true })
  })

  test('refuses anything that is not an object', () => {
    for (const text of ['[]', '"scan"', 'null', '42', 'true']) {
      assert.match(parseManifestObject(text, FIELDS).error ?? '', /must be a JSON object/, text)
    }
  })

  test('reports invalid JSON with the parser message', () => {
    assert.match(parseManifestObject('nope', FIELDS).error ?? '', /not valid JSON/)
  })

  test('reads a file saved with a byte-order mark', () => {
    // A Windows editor or PowerShell 5.1 writes one, and JSON.parse answers
    // "Unexpected token '\uFEFF'" — which reads as a broken manifest rather than an encoding.
    assert.deepEqual(parseManifestObject('\uFEFF{"scan":["src"]}', FIELDS), { record: { scan: ['src'] } })
  })
})

describe('the repository-relative path rule', () => {
  test('accepts a nested path and normalizes separators', () => {
    assert.deepEqual(relativePath('docs/02-exec/a.md', 'entry'), { path: 'docs/02-exec/a.md' })
    assert.deepEqual(relativePath('docs\\a.md', 'entry'), { path: 'docs/a.md' })
    assert.deepEqual(relativePath('docs/', 'entry'), { path: 'docs' })
  })

  test('rejects every way out of the repository, drive letters included', () => {
    // The negative half. `C:/x` is the form that used to pass: slash normalization leaves
    // it untouched, and `resolve('G:/repo', 'C:/x')` is `C:\x`.
    for (const value of ['../x', 'a/../../b', '/etc', 'C:/x', 'C:\\x', 'c:/x', 'C:x', '\\\\server\\share']) {
      assert.match(relativePath(value, 'entry').error ?? '', /must be a relative path/, value)
    }
  })

  test('names the field so a hand-written manifest points at itself', () => {
    assert.match(relativePath('', 'each `scan` entry').error ?? '', /each `scan` entry must be a non-empty string/)
  })
})

describe('containment after resolution', () => {
  test('accepts a path under the root and rejects one that leaves it', () => {
    const root = resolve('repo')
    assert.equal(insideRoot(root, resolve(root, 'docs/a.md')), true)
    assert.equal(insideRoot(root, resolve(root, '../outside.md')), false)
  })

  test('rejects an absolute path a drive letter survives as, which relative() reports literally', () => {
    // The reason the rule cannot be `relative(root, abs).startsWith('..')` alone: on
    // Windows this relative path is `C:\x`, which starts with a letter, not with `..`.
    assert.equal(insideRoot(resolve('repo'), 'C:/x'), false)
  })
})
