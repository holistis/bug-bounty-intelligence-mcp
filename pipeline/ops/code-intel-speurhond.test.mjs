import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSemgrep } from './code-intel-speurhond.mjs'

const echt = JSON.parse(readFileSync(new URL('./semgrep-voorbeeld.json', import.meta.url), 'utf8'))

test('echte Semgrep-uitvoer wordt omgezet: command injection, md5 en eval komen door', () => {
  const r = parseSemgrep(echt)
  assert.equal(r.length, 3)
  const ci = r.find(x => x.check.includes('detect-child-process'))
  assert.equal(ci.severity, 'High')
  assert.equal(ci.tool, 'semgrep')
  assert.equal(ci.file, 'pipeline/ops/semgrep-sample/vulnerable.js', 'Windows-backslashes moeten naar voorwaartse slash')
  assert.deepEqual(ci.lines, [7])
  assert.ok(ci.description.length > 0)
  assert.equal(r.find(x => x.check.includes('md5-used-as-password')).severity, 'Medium')
  assert.equal(r.find(x => x.check.includes('eval-detected')).severity, 'Medium')
})

test('onbekende/ontbrekende ernst en zekerheid vallen terug op Info / 0.3', () => {
  const j = { results: [{ check_id: 'x', path: 'src/a.js', start: { line: 1 }, end: { line: 1 }, extra: { message: 'y' } }] }
  const r = parseSemgrep(j)
  assert.equal(r[0].severity, 'Info')
  assert.equal(r[0].confidence, 0.3)
})

test('test-, mock- en node_modules-paden vallen af, ontbrekend pad ook, lege invoer geeft niets', () => {
  const j = {
    results: [
      { check_id: 'a', path: 'test/foo.spec.js', start: { line: 1 }, end: { line: 1 }, extra: { severity: 'ERROR' } },
      { check_id: 'b', path: 'node_modules/pkg/index.js', start: { line: 1 }, end: { line: 1 }, extra: { severity: 'ERROR' } },
      { check_id: 'c', path: '', start: { line: 1 }, end: { line: 1 }, extra: { severity: 'ERROR' } },
    ],
  }
  assert.deepEqual(parseSemgrep(j), [])
  assert.deepEqual(parseSemgrep({}), [])
  assert.deepEqual(parseSemgrep(null), [])
})

test('een regelbereik van meer dan 1 regel geeft een oplopende reeks, begrensd op 40', () => {
  const j = { results: [{ check_id: 'x', path: 'src/a.js', start: { line: 10 }, end: { line: 13 }, extra: { severity: 'WARNING' } }] }
  assert.deepEqual(parseSemgrep(j)[0].lines, [10, 11, 12, 13])
})
