// Keeps the "Example session" in README.md equal to what list_vulnerability_patterns really returns for LENDING.
// The example showed older numbers (for example "36% accepted (131 cases)") after the dataset grew to 9,200 findings.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

test('README "Example session" shows the current output of list_vulnerability_patterns for LENDING', async () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const call = '> list_vulnerability_patterns({ protocol_type: "LENDING" })'
  const at = readme.indexOf(call)
  assert.notEqual(at, -1, 'README.md has the LENDING example call')
  const after = readme.slice(at + call.length)
  const shown = after.slice(0, after.indexOf('\n> ')).trim()

  const transport = new StdioClientTransport({ command: 'node', args: ['index.mjs'] })
  const client = new Client({ name: 'readme-example-test', version: '0.0.1' }, { capabilities: {} })
  await client.connect(transport)
  try {
    const r = await client.callTool({ name: 'list_vulnerability_patterns', arguments: { protocol_type: 'LENDING' } })
    assert.equal(shown, r.content[0].text.trim(), 'the README example differs from the server output; copy the current output into README.md')
  } finally {
    await client.close()
  }
})
