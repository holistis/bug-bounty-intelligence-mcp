import { test } from 'node:test'
import assert from 'node:assert/strict'
import { telJudgeAudits, telJudgeMap } from './hertel-oudere-mappen.mjs'

test('telJudgeAudits: zelfde regel als telStreng, voor streng bekend en streng hypotheses', () => {
  const verdicts = [
    { a: { match: 'H-1' }, b: { match: 'H-1' } }, // streng
    { a: { match: 'H-1' }, b: { match: 'H-1' } }, // zelfde bekende nummer: hypotheses +1, bekend niet
    { a: { match: 'H-2' }, b: { match: null, ongeldig: 'onbekend-id' } }, // een weggegooid, ander vond iets: alleen bovengrens
    { a: { match: null, ongeldig: 'geen-json' }, b: { match: null, ongeldig: 'geen-json' } }, // beide weggegooid: nooit
    { a: { match: null, ongeldig: 'geen-json' }, b: { match: null } }, // een weggegooid, ander vond niets: nooit
    { a: { match: 'H-3' }, b: { match: 'H-4' } }, // oneens: nooit
  ]
  const r = telJudgeAudits([{ verdicts, bekend: new Set(['H-1', 'H-2', 'H-3', 'H-4']) }])
  assert.equal(r.hypotheses, 6)
  assert.equal(r.weggegooid, 4)
  assert.equal(r.hypothesesOnder, 2)
  assert.equal(r.hypothesesBoven, 3)
  assert.equal(r.bekendOnder, 1)
  assert.equal(r.bekendBoven, 2)
})

test('telJudgeAudits: een nummer dat niet in de lijst van bekende nummers staat, telt niet', () => {
  const verdicts = [{ a: { match: 'H-9' }, b: { match: null, ongeldig: 'onbekend-id' } }]
  const r = telJudgeAudits([{ verdicts, bekend: new Set(['H-1']) }])
  assert.equal(r.hypothesesBoven, 0)
  assert.equal(r.bekendBoven, 0)
})

test('evmbench uit judge/: ondergrens gelijk aan de gepubliceerde 29, bereik 29 tot 30 bekend en 45 tot 47 hypotheses', () => {
  const r = telJudgeMap(process.cwd(), '2026-10-26-evmbench')
  assert.equal(r.bekendUitRegister, true)
  assert.equal(r.audits, 40)
  assert.equal(r.hypotheses, 1537)
  assert.equal(r.weggegooid, 3)
  assert.deepEqual([r.bekendOnder, r.bekendBoven], [29, 30])
  assert.deepEqual([r.hypothesesOnder, r.hypothesesBoven], [45, 47])
})

test('lab-sealed uit judge/: ondergrens gelijk aan de gepubliceerde 12 en 16, bereik ongewijzigd', () => {
  const een = telJudgeMap(process.cwd(), '2026-10-31-lab-sealed', 'lab-1')
  const twee = telJudgeMap(process.cwd(), '2026-10-31-lab-sealed', 'lab-2')
  assert.equal(een.weggegooid, 0)
  assert.deepEqual([een.bekendOnder, een.bekendBoven], [12, 12])
  assert.equal(twee.weggegooid, 6)
  assert.deepEqual([twee.bekendOnder, twee.bekendBoven], [16, 16])
  assert.deepEqual([twee.hypothesesOnder, twee.hypothesesBoven], [25, 25])
})
