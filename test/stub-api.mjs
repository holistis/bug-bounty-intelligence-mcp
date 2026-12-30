// Voorgeladen module voor de tests (node --import): vervangt fetch naar https://x402.tokenizen.nl door
// een nepserver, zodat de betaalde weg getest kan worden zonder echte betaling en zonder netwerk.
// STUB_MODE: challenge | accept-payment | refuse-payment | no-payto | server-error | network-error | settle-false | empty-200 | accepted-202 | client-error
//            precheck-ok | precheck-empty | precheck-not-found | precheck-unavailable | precheck-invalid | precheck-rate-limit
// STUB_LOG: pad van een bestand waar elk verzoek als een JSON-regel in komt.
import { appendFileSync } from 'node:fs'

const API = 'https://x402.tokenizen.nl'
const PAY_TO = '0x000000000000000000000000000000000000dEaD'
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const echteFetch = globalThis.fetch

const TIER_AMOUNTS = {
  '/api/bug-intel-quick':   '1000000',
  '/api/bug-intel':         '5000000',
  '/api/bug-intel-deep-1k': '25000000',
  '/api/bug-intel-deep-3k': '70000000',
  '/api/bug-intel-deep-6k': '140000000',
}

function challenge(pathname = '/api/bug-intel', extra = {}) {
  const amount = TIER_AMOUNTS[pathname] ?? '5000000'
  return {
    x402Version: 2,
    error: 'PAYMENT-SIGNATURE header is required',
    resource: { url: `${API}${pathname}`, description: 'test', mimeType: 'application/json' },
    accepts: [{ scheme: 'exact', network: 'eip155:8453', amount, maxAmountRequired: amount, asset: USDC, payTo: PAY_TO, maxTimeoutSeconds: 300, extra: { name: 'USD Coin', version: '2' } }],
    extensions: { bazaar: { info: {} } },
    stripe_alternative: { url: 'https://example.invalid/not-passed-on' },
    ...extra,
  }
}

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

globalThis.fetch = async (url, opts = {}) => {
  const parsed = new URL(String(url))
  if (parsed.origin !== API) return echteFetch(url, opts)
  const header = opts.headers?.['PAYMENT-SIGNATURE'] ?? null
  if (process.env.STUB_LOG) appendFileSync(process.env.STUB_LOG, JSON.stringify({ url: String(url), method: opts.method ?? 'GET', paymentSignature: header, body: opts.body ?? null, redirect: opts.redirect ?? null }) + '\n')
  const mode = process.env.STUB_MODE ?? 'challenge'

  if (parsed.pathname === '/api/bug-intel/precheck') {
    if (mode === 'server-error') return json(503, { error: 'unavailable' })
    if (mode === 'network-error') throw new TypeError('fetch failed')
    if (mode === 'precheck-invalid') return json(400, { ok: false, reason: 'invalid_repo', message: 'Use owner/repo or a github.com URL.' })
    if (mode === 'precheck-rate-limit') return json(429, { ok: false, error: 'Too many requests' })
    if (mode === 'precheck-not-found') return json(200, { ok: false, reason: 'not_found', message: 'Repository not found or private.' })
    if (mode === 'precheck-unavailable') return json(200, { ok: null, reason: 'git_unavailable', message: 'Precheck worker busy.' })
    if (mode === 'precheck-empty') {
      return json(200, {
        ok: true,
        repo: parsed.searchParams.get('repo') ?? 'org/empty',
        solidityFiles: 12,
        inScopeFiles: 0,
        inScopeKb: 0,
        skipped: { tests: 10, mocks: 2 },
        submodules: { declared: 0, fetchable: 0, gitmodulesBlob: false },
        estimate: { readKb: 0, coveragePct: 0, note: 'No in-scope Solidity files.' },
      })
    }
    return json(200, {
      ok: true,
      repo: parsed.searchParams.get('repo') ?? 'org/protocol',
      solidityFiles: 40,
      inScopeFiles: 15,
      inScopeKb: 82,
      skipped: { tests: 20, interfaces: 5 },
      submodules: { declared: 2, fetchable: 0, gitmodulesBlob: true },
      estimate: { readKb: 82, coveragePct: 100, note: 'Estimate.' },
    })
  }

  if (mode === 'server-error') return json(503, { error: 'unavailable' })
  if (mode === 'empty-200' && header) return new Response('', { status: 200 })
  if (mode === 'accepted-202' && header) return json(202, { jobId: 'bi-test-3', status: 'queued' })
  if (mode === 'client-error' && header) return json(400, { error: 'bad request' })
  if (mode === 'network-error' && header) throw new TypeError('fetch failed')
  if (mode === 'settle-false' && header) return json(200, { jobId: 'bi-test-2', status: 'queued' }, { 'PAYMENT-RESPONSE': Buffer.from(JSON.stringify({ success: false, errorReason: 'insufficient_funds', network: 'eip155:8453' })).toString('base64') })
  if (mode === 'no-payto') return json(402, { x402Version: 2, accepts: [{ scheme: 'exact', network: 'eip155:8453' }] })
  if (mode === 'refuse-payment') return json(402, challenge(parsed.pathname, { error: 'invalid payment: signature does not match' }))
  if (mode === 'accept-payment' && header) {
    const receipt = { success: true, transaction: '0x' + 'ab'.repeat(32), network: 'eip155:8453', payer: '0x' + '11'.repeat(20) }
    return json(200, { jobId: 'bi-test-1', status: 'queued' }, { 'PAYMENT-RESPONSE': Buffer.from(JSON.stringify(receipt)).toString('base64') })
  }
  return json(402, challenge(parsed.pathname))
}
