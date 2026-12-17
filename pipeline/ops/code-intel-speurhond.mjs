#!/usr/bin/env node
/**
 * Speurhond voor gewone code (JS/TS/Python, geen Solidity): draait Semgrep op een project en zet de
 * uitkomst om naar dezelfde bevindingvorm als bug-intel-speurhond.mjs. Zelfde regel: de uitkomst is
 * APART GELABELDE context voor het model, nooit een eigen bevinding, en deze speurhond is NIET aangesloten
 * op enige runner, tool of betaalstroom — hij staat helemaal los, zie pipeline/README.md voor de reden.
 *
 *   node pipeline/ops/code-intel-speurhond.mjs <projectmap> [--uit pad.json]
 *
 * Draai dit alleen op code die je vertrouwt of in een wegwerp-sandbox: Semgrep leest bestanden maar
 * voert ze niet uit, maar een adversarial repo kan altijd rare paden/symlinks bevatten.
 *
 * Status: ok | niet-beschikbaar | niet-compileerbaar (Semgrep geeft zelden "niet-compileerbaar";
 * een syntaxfout in één bestand slaat Semgrep gewoon over en gaat door met de rest). Getest tegen
 * echte Semgrep-uitvoer (zie test en semgrep-voorbeeld.json).
 */
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const SEV = { ERROR: 'High', WARNING: 'Medium', INFO: 'Low', CRITICAL: 'Critical' }
const CONF = { HIGH: 0.9, MEDIUM: 0.6, LOW: 0.3 }
const OVERGESLAGEN_PAD = /(^|[/\\])(node_modules|vendor|dist|build|\.venv|venv|site-packages|test|tests|__tests__|__mocks__|mock|mocks)([/\\]|$)/i

/** Semgrep --json uitvoer naar bevindingen. Test-/vendor-paden en dependencies worden weggelaten. */
export function parseSemgrep(json) {
  const uit = []
  for (const r of json?.results ?? []) {
    const pad = String(r.path ?? '').replace(/\\/g, '/')
    if (!pad || OVERGESLAGEN_PAD.test(pad)) continue
    const beginRegel = r.start?.line, eindRegel = r.end?.line ?? beginRegel
    const regels = beginRegel == null ? [] : (eindRegel > beginRegel
      ? Array.from({ length: Math.min(eindRegel - beginRegel + 1, 40) }, (_, i) => beginRegel + i)
      : [beginRegel])
    uit.push({
      tool: 'semgrep', check: r.check_id, severity: SEV[r.extra?.severity] ?? 'Info', confidence: CONF[r.extra?.metadata?.confidence] ?? 0.3,
      file: pad, function: '', contract: '', lines: regels,
      title: r.check_id, description: String(r.extra?.message ?? '').replace(/\s+/g, ' ').trim().slice(0, 400),
    })
  }
  return uit
}

function draai(map) {
  const uit = join(mkdtempSync(join(tmpdir(), 'code-speur-')), 'semgrep.json')
  const r = spawnSync('semgrep', ['--config=auto', '--json', '--timeout=300', '--output', uit, map], { encoding: 'utf8', timeout: 300_000 })
  if (r.error) return { status: 'niet-beschikbaar', reden: String(r.error.message).slice(0, 120), bevindingen: [] }
  if (!existsSync(uit)) return { status: 'niet-compileerbaar', reden: String(r.stderr ?? '').split('\n').filter(Boolean).slice(-3).join(' | ').slice(0, 300), bevindingen: [] }
  const j = JSON.parse(readFileSync(uit, 'utf8'))
  return { status: 'ok', bevindingen: parseSemgrep(j) }
}

if (process.argv[1] && process.argv[1].endsWith('code-intel-speurhond.mjs')) {
  const map = process.argv[2]
  if (!map) { console.error('gebruik: <projectmap> [--uit pad.json]'); process.exit(2) }
  const resultaat = draai(map)
  console.log(`semgrep: ${resultaat.status}${resultaat.reden ? ' (' + resultaat.reden + ')' : ''}, ${resultaat.bevindingen.length} bevinding(en)`)
  const ui = process.argv.indexOf('--uit')
  if (ui > 0) writeFileSync(process.argv[ui + 1], JSON.stringify(resultaat, null, 1))
}
