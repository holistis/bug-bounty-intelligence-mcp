// Tests for precheck_contract and multi-tier scan_contract routing (quick / full / deep-1k / deep-3k / deep-6k).
// Uses test/stub-api.mjs (offline, no real payment, no network).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const STUB = resolve('test/stub-api.mjs')
const INDEX = resolve(process.env.INDEX_PATH ?? 'index.mjs')

function rpc(proc, payload) {
  return new Promise((resolveFn, reject) => {
    let buf = ''
    const onData = (chunk) => {
      buf += chunk.toString()
      for (const line of buf.split('\n')) {
        if (!line.trim()) continue
        try {
          const msg = JSON.parse(line)
          if (msg.id === payload.id) { proc.stdout.off('data', onData); resolveFn(msg); return }
        } catch {}
      }
    }
    proc.stdout.on('data', onData)
    proc.stdin.write(JSON.stringify(payload) + '\n')
    setTimeout(() => { proc.stdout.off('data', onData); reject(new Error('timeout')) }, 10_000)
  })
}

async function runWithStub(mode, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'x402-tiers-'))
  const logPad = join(dir, 'requests.jsonl')
  const proc = spawn(process.execPath, ['--import', STUB, INDEX], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, STUB_MODE: mode, STUB_LOG: logPad },
  })
  try {
    await rpc(proc, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } })
    const call = (name, args, meta) => rpc(proc, {
      jsonrpc: '2.0', id: Math.floor(Math.random() * 1e9) + 2, method: 'tools/call',
      params: { name, arguments: args, ...(meta ? { _meta: meta } : {}) },
    })
    const requests = () => {
      try { return readFileSync(logPad, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch { return [] }
    }
    return await fn(call, requests)
  } finally {
    proc.kill()
    rmSync(dir, { recursive: true, force: true })
  }
}

const FAKE_PAYMENT = { x402Version: 2, payload: { signature: '0x' + 'cd'.repeat(65) } }

test('precheck_contract: ok=true with in-scope Solidity returns scope, coverage and tier guidance', async () => {
  await runWithStub('precheck-ok', async (call, requests) => {
    const res = await call('precheck_contract', { repo_url: 'https://github.com/org/protocol' })
    assert.notEqual(res.result.isError, true)
    const text = res.result.content[0].text
    assert.ok(text.includes('In-scope files: 15 (82 KB)'))
    assert.ok(text.includes('Estimated coverage (quick/full scan): 100%'))
    assert.match(text, /tier: "quick"/)
    assert.match(text, /tier: "deep-1k"/)
    const reqs = requests()
    assert.equal(reqs.length, 1)
    assert.equal(reqs[0].method, 'GET')
    assert.ok(reqs[0].url.includes('/api/bug-intel/precheck?repo='))
  })
})

test('precheck_contract: ok=true with 0 in-scope files warns not to submit a paid scan', async () => {
  await runWithStub('precheck-empty', async (call) => {
    const res = await call('precheck_contract', { repo_url: 'org/empty' })
    assert.notEqual(res.result.isError, true)
    assert.match(res.result.content[0].text, /Do not submit a paid scan/i)
  })
})

test('precheck_contract: handles not-found, unavailable, 400, 429 and 503 cleanly', async () => {
  await runWithStub('precheck-not-found', async (call) => {
    const res = await call('precheck_contract', { repo_url: 'org/private' })
    assert.equal(res.result.isError, true)
    assert.match(res.result.content[0].text, /not found or private/i)
  })
  await runWithStub('precheck-unavailable', async (call) => {
    const res = await call('precheck_contract', { repo_url: 'org/protocol' })
    assert.notEqual(res.result.isError, true)
    assert.match(res.result.content[0].text, /temporarily unavailable/i)
  })
  await runWithStub('precheck-invalid', async (call) => {
    const res = await call('precheck_contract', { repo_url: 'bad' })
    assert.equal(res.result.isError, true)
    assert.match(res.result.content[0].text, /Invalid repository/i)
  })
  await runWithStub('precheck-rate-limit', async (call) => {
    const res = await call('precheck_contract', { repo_url: 'org/protocol' })
    assert.equal(res.result.isError, true)
    assert.match(res.result.content[0].text, /rate limit/i)
  })
  await runWithStub('server-error', async (call) => {
    const res = await call('precheck_contract', { repo_url: 'org/protocol' })
    assert.equal(res.result.isError, true)
    assert.match(res.result.content[0].text, /HTTP 503/)
  })
})

test('precheck_contract: rejects missing or non-string repo_url without calling the API', async () => {
  await runWithStub('precheck-ok', async (call, requests) => {
    for (const bad of [{}, { repo_url: '' }, { repo_url: 123 }]) {
      const res = await call('precheck_contract', bad)
      assert.equal(res.result.isError, true)
    }
    assert.equal(requests().length, 0)
  })
})

const TIER_CASES = [
  ['quick',   '/api/bug-intel-quick',   '1000000',   '$1 USDC'],
  ['full',    '/api/bug-intel',         '5000000',   '$5 USDC'],
  ['deep-1k', '/api/bug-intel-deep-1k', '25000000',  '$25 USDC'],
  ['deep-3k', '/api/bug-intel-deep-3k', '70000000',  '$70 USDC'],
  ['deep-6k', '/api/bug-intel-deep-6k', '140000000', '$140 USDC'],
]

for (const [tier, expectedPath, expectedAmount, expectedPrice] of TIER_CASES) {
  test(`scan_contract tier "${tier}": unpaid returns exact x402 challenge for ${expectedPath} (${expectedPrice})`, async () => {
    await runWithStub('challenge', async (call, requests) => {
      const res = await call('scan_contract', { repo_url: 'https://github.com/org/repo', tier })
      assert.equal(res.result.isError, true)
      const sc = res.result.structuredContent
      assert.equal(sc.accepts[0].amount, expectedAmount)
      assert.equal(sc.resource.url, `https://x402.tokenizen.nl${expectedPath}`)
      assert.equal(requests()[0].url, `https://x402.tokenizen.nl${expectedPath}`)
    })
  })

  test(`scan_contract tier "${tier}": paid call routes to ${expectedPath} and returns settlement`, async () => {
    await runWithStub('accept-payment', async (call, requests) => {
      const res = await call('scan_contract', { repo_url: 'https://github.com/org/repo', tier }, { 'x402/payment': FAKE_PAYMENT })
      assert.notEqual(res.result.isError, true)
      assert.ok(res.result.content[0].text.includes(`Tier: ${tier} (${expectedPrice})`))
      assert.equal(res.result._meta['x402/payment-response'].success, true)
      assert.equal(requests()[0].url, `https://x402.tokenizen.nl${expectedPath}`)
      assert.equal(requests()[0].redirect, 'error')
    })
  })
}

test('scan_contract: invalid tier is rejected before any HTTP call', async () => {
  await runWithStub('challenge', async (call, requests) => {
    for (const bad of ['mega', '', 42, null]) {
      const res = await call('scan_contract', { repo_url: 'https://github.com/org/repo', tier: bad })
      assert.equal(res.result.isError, true)
      assert.match(res.result.content[0].text, /invalid tier/i)
    }
    assert.equal(requests().length, 0)
  })
})
