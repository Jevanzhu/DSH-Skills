/**
 * Tests for `verify-md-wrap.ts`: one physical line per paragraph. Each exemption is a
 * rule real prose leans on, so every one is exercised beside the violation it must not
 * swallow — a wrap rule that stopped reporting would look exactly like a clean
 * repository, and only a red case can tell the two apart.
 *
 * Run with: node --test skills/dsh-project-harness/scripts/verify-md-wrap.spec.ts
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, describe, test } from 'node:test'
import { findWrapViolations } from './verify-md-wrap.ts'

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'verify-md-wrap.ts')

const roots: string[] = []
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

/** A repository root holding exactly one Markdown document. */
function repo(markdown: string): string {
  const root = mkdtempSync(join(tmpdir(), 'harness-md-wrap-'))
  roots.push(root)
  writeFileSync(join(root, 'doc.md'), markdown)
  return root
}

describe('what counts as a wrapped paragraph', () => {
  test('flags two consecutive prose lines', () => {
    const violations = findWrapViolations('# Title\n\nfirst line\nsecond line\n')
    assert.equal(violations.length, 1)
    assert.equal(violations[0]?.text, 'first line')
    assert.equal(violations[0]?.nextText, 'second line')
  })

  test('leaves blank-line separated paragraphs alone', () => {
    assert.deepEqual(findWrapViolations('one\n\ntwo\n'), [])
  })

  test('treats a list item followed by a continuation as list layout', () => {
    // The continuation of a list item is indented prose the author deliberately broke;
    // the rule targets prose paragraphs, not list structure.
    assert.deepEqual(findWrapViolations('- one\ntwo\n'), [])
  })

  test('treats consecutive table rows as table layout', () => {
    assert.deepEqual(findWrapViolations('| a | b |\n| c | d |\n'), [])
  })

  test('honors an explicit hard break', () => {
    assert.deepEqual(findWrapViolations('first\\\nsecond\n'), [])
    assert.deepEqual(findWrapViolations('first  \nsecond\n'), [])
  })

  test('ignores fenced code, frontmatter and HTML comments', () => {
    assert.deepEqual(findWrapViolations('\`\`\`\ncode one\ncode two\n\`\`\`\n'), [])
    assert.deepEqual(findWrapViolations('---\na: 1\nb: 2\n---\n'), [])
    assert.deepEqual(findWrapViolations('<!--\ncomment one\ncomment two\n-->\n'), [])
  })

  test('a heading followed by prose is not a wrapped paragraph', () => {
    assert.deepEqual(findWrapViolations('## Heading\nprose\n'), [])
  })
})

describe('the gate', () => {
  test('passes a document that keeps one paragraph per line', () => {
    const result = spawnSync(process.execPath, [GATE, '--root', repo('# Doc\n\none paragraph\n')], { encoding: 'utf8' })
    assert.equal(result.status, 0, `${result.stdout}${result.stderr}`)
    assert.match(result.stdout ?? '', /one physical line per paragraph/)
  })

  test('fails a wrapped paragraph, naming both lines', () => {
    const result = spawnSync(process.execPath, [GATE, '--root', repo('# Doc\n\nfirst line\nsecond line\n')], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr ?? '', /doc\.md:3 — continues onto line 4; join into one physical line/)
  })
})
