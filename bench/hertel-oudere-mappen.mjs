#!/usr/bin/env node
/**
 * Rekent de vijf oudere mappen met weggegooide antwoorden opnieuw door, met de data die er al ligt (res-*.json, of de
 * judge/-bestanden waar een map geen res-*.json heeft: evmbench en lab-sealed): geen
 * nieuwe rechter-aanroepen, geen OpenRouter-kosten. Dit is ONS EIGEN mechanische bereik, geen reconstructie van Tom
 * Smart zijn methode (open check 1 in results/README.md blijft open tot een van onze commando's zijn getallen haalt):
 *
 *  - ondergrens: de gepubliceerde regel, ongewijzigd. Een weggegooid antwoord telt als "geen treffer".
 *  - bovengrens: is van de twee rechters een weggegooid en vond de ander een echt bekend nummer, dan telt dat als een
 *    treffer (het voordeel van de twijfel: misschien was de weggegooide rechter het er wel mee eens). Zijn BEIDE
 *    weggegooid, dan redt dat voordeel niets (4 nov 2026, dezelfde reden als bij de layeredge-100-procent).
 *
 *   node bench/hertel-oudere-mappen.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const MAPPEN = ['2026-10-24-dev-set', '2026-10-24-dev-set-2', '2026-10-25-v31', '2026-10-26-evmbench', '2026-10-31-lab-sealed']

/** Telt de streng-gevonden hypotheses in een hypothesesLijst (uit res-*.json), met of zonder het voordeel van de twijfel. */
export function telStreng(hypothesesLijst, { bovengrens = false } = {}) {
  let streng = 0, weggegooid = 0
  for (const h of hypothesesLijst) {
    let { a, b } = h
    if (a.ongeldig) weggegooid++
    if (b.ongeldig) weggegooid++
    if (bovengrens) {
      if (a.ongeldig && !b.ongeldig && b.match) a = { match: b.match }
      else if (b.ongeldig && !a.ongeldig && a.match) b = { match: a.match }
    }
    if (a.match && a.match === b.match && !a.ongeldig && !b.ongeldig) streng++
  }
  return { streng, weggegooid, hypotheses: hypothesesLijst.length }
}

/** Alle res-*.json van een map bij elkaar opgeteld, per lezing. Andere mappen bewaren geen a/b per hypothese (ouder formaat: alleen totalen) en kunnen hier niet mee herteld worden. */
export function telMap(wortel, map) {
  const dir = `${wortel}/results/${map}`
  if (!existsSync(dir)) return undefined
  const bestanden = readdirSync(dir).filter((f) => /^res-.*\.json$/.test(f))
  if (bestanden.length === 0) return { map, bestanden: [], nietGeschikt: 'geen res-*.json: dit is een ouder formaat met alleen totalen per audit, geen a/b per hypothese' }
  let onder = 0, boven = 0, hyps = 0, weggegooid = 0
  for (const f of bestanden) {
    const j = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))
    for (const w of Object.values(j.wedstrijden)) {
      const u = telStreng(w.hypothesesLijst, { bovengrens: false })
      const o = telStreng(w.hypothesesLijst, { bovengrens: true })
      onder += u.streng; boven += o.streng; hyps += u.hypotheses; weggegooid += u.weggegooid
    }
  }
  return { map, bestanden, hypotheses: hyps, weggegooid, strengOndergrens: onder, strengBovengrens: boven }
}

// Toegevoegd voor open check 1 (results/README.md): 2026-10-26-evmbench en 2026-10-31-lab-sealed hebben geen res-*.json,
// maar hun judge/-bestanden bewaren wel per hypothese het antwoord van beide rechters, met het veld `ongeldig` bij een
// weggegooid antwoord. Daaruit kan hetzelfde bereik worden berekend als hierboven, met dezelfde regel.
//  - streng bekend: per audit het aantal verschillende bekende nummers met een strenge treffer, opgeteld over de audits
//    (dezelfde telling als "strict all" in de check.mjs van die mappen).
//  - streng hypotheses: het aantal hypotheses met een strenge treffer.
// Een antwoord telt alleen als treffer als het nummer in known-finding-ids.json van die audit staat (evmbench) of, waar
// zo'n lijst niet in de map ligt (lab-sealed), als het de vorm H-1 of M-1 heeft, zoals in de check.mjs van die map.

const geldig = (id) => typeof id === 'string' && /^[HM]-?\d+$/.test(id)

/** Leest een judge-bestand ({ verdicts: [...] }) en geeft per hypothese a en b terug. */
function leesVerdicts(pad) {
  const j = JSON.parse(readFileSync(pad, 'utf8'))
  if (!Array.isArray(j.verdicts)) throw new Error(`${pad}: geen verdicts-lijst`)
  return j.verdicts
}

/**
 * Bereik voor een lijst audits: [{ verdicts, bekend }], waarbij bekend een Set met de bekende nummers is of null.
 * Geeft hypotheses, weggegooide antwoorden, en onder- en bovengrens voor streng bekend en streng hypotheses.
 */
export function telJudgeAudits(audits) {
  const uit = { audits: audits.length, hypotheses: 0, weggegooid: 0, bekendOnder: 0, bekendBoven: 0, hypothesesOnder: 0, hypothesesBoven: 0 }
  for (const { verdicts, bekend } of audits) {
    const echt = (id) => geldig(id) && (bekend ? bekend.has(id) : true)
    const onder = new Set(), boven = new Set()
    for (const h of verdicts) {
      uit.hypotheses++
      const a = h.a ?? {}, b = h.b ?? {}
      const aw = !!a.ongeldig, bw = !!b.ongeldig
      if (aw) uit.weggegooid++
      if (bw) uit.weggegooid++
      if (!aw && !bw && echt(a.match) && a.match === b.match) {
        onder.add(a.match); boven.add(a.match); uit.hypothesesOnder++; uit.hypothesesBoven++
      } else if (aw && !bw && echt(b.match)) {
        boven.add(b.match); uit.hypothesesBoven++
      } else if (bw && !aw && echt(a.match)) {
        boven.add(a.match); uit.hypothesesBoven++
      }
    }
    uit.bekendOnder += onder.size
    uit.bekendBoven += boven.size
  }
  return uit
}

/** Leest de judge/-bestanden van evmbench of van een lab-sealed-run. Geeft undefined als de map er niet is. */
export function telJudgeMap(wortel, map, run = null) {
  const dir = `${wortel}/results/${map}`
  const judgeDir = run ? `${dir}/judge/${run}` : `${dir}/judge`
  if (!existsSync(judgeDir)) return undefined
  const registerPad = `${dir}/known-finding-ids.json`
  const register = existsSync(registerPad) ? JSON.parse(readFileSync(registerPad, 'utf8')).audits : null
  const audits = readdirSync(judgeDir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const audit = f.replace(/\.json$/, '')
    const bekend = register ? new Set(register[audit] ?? []) : null
    return { verdicts: leesVerdicts(`${judgeDir}/${f}`), bekend }
  })
  return { map: run ? `${map} ${run}` : map, bekendUitRegister: !!register, ...telJudgeAudits(audits) }
}

export const JUDGE_MAPPEN = [['2026-10-26-evmbench', null], ['2026-10-31-lab-sealed', 'lab-1'], ['2026-10-31-lab-sealed', 'lab-2']]

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wortel = process.cwd()
  for (const map of MAPPEN) {
    const r = telMap(wortel, map)
    if (!r) { console.log(`${map}: map niet gevonden`); continue }
    if (r.nietGeschikt) { console.log(`${map.padEnd(22)} geen res-*.json; zie de judge/-berekening hieronder`); continue }
    console.log(`${map.padEnd(22)} hypotheses ${String(r.hypotheses).padStart(3)} | weggegooid ${String(r.weggegooid).padStart(3)} | streng ondergrens ${r.strengOndergrens} | streng bovengrens ${r.strengBovengrens} (${r.bestanden.join(', ')})`)
  }
  console.log('')
  console.log('Uit de judge/-bestanden (per hypothese a en b), zelfde regel:')
  for (const [map, run] of JUDGE_MAPPEN) {
    const r = telJudgeMap(wortel, map, run)
    if (!r) { console.log(`${map}${run ? ' ' + run : ''}: judge-map niet gevonden`); continue }
    console.log(`${r.map.padEnd(30)} audits ${String(r.audits).padStart(2)} | hypotheses ${String(r.hypotheses).padStart(4)} | weggegooid ${String(r.weggegooid).padStart(2)} | streng bekend ${r.bekendOnder} tot ${r.bekendBoven} | streng hypotheses ${r.hypothesesOnder} tot ${r.hypothesesBoven}${r.bekendUitRegister ? '' : ' | geen lijst met bekende nummers in de map, vorm H-1/M-1 telt'}`)
  }
}
