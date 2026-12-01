// Test fixture: a hand-written MCP server on stdio (the 2025 era: `initialize`) that appends the
// client info it was introduced with to the file named by argv[2], one JSON object per line, and
// answers the few calls a pool makes after the handshake. It records what the SERVER saw, which is
// the one place a client's own name and version can be read from (packaging 验收 7).
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const record = process.argv[2]
const send = (message) =>
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)

createInterface({ input: process.stdin }).on('line', (line) => {
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return
  }
  // Notifications carry no id and get no answer.
  if (message.id === undefined) return
  if (message.method === 'initialize') {
    appendFileSync(record, `${JSON.stringify(message.params.clientInfo)}\n`)
    send({
      id: message.id,
      result: {
        protocolVersion: message.params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'handshake-recorder', version: '1' },
      },
    })
  } else if (message.method === 'tools/list') {
    send({
      id: message.id,
      result: {
        tools: [{ name: 'echo', description: 'echoes', inputSchema: { type: 'object' } }],
      },
    })
  } else {
    send({ id: message.id, error: { code: -32601, message: 'Method not found' } })
  }
})
