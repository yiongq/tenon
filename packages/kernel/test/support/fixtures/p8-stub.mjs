// PROBE (probe/packaging-p8, never merged): the stdio connector P8 (k) starts from the installed app.
// One tool with an output schema, so that a call goes through the app's schema-validation worker.
// What the client said in the handshake goes, one JSON line per request, to the file named by P8_STUB_OUT.
import { Server } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { appendFileSync } from 'node:fs'

const out = process.env['P8_STUB_OUT']
const note = (what, extra) => {
  if (out === undefined || out === '') return
  try {
    appendFileSync(out, JSON.stringify({ what, at: new Date().toISOString(), ...extra }) + '\n')
  } catch {
    /* the probe reads what it can */
  }
}
const tools = [
  {
    name: 'echo',
    description: 'P8 stub: returns its text, with structured content that has an output schema',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
    outputSchema: {
      type: 'object',
      properties: { echoed: { type: 'string' } },
      required: ['echoed'],
    },
  },
]
const server = new Server(
  { name: 'p8-stub', version: '1' },
  { capabilities: { tools: { listChanged: false } } },
)
const seen = (method, ctx) =>
  note(method, {
    clientVersion: server.getClientVersion?.() ?? null,
    envelopeClientInfo: ctx?.mcpReq?.envelope?.clientInfo ?? null,
  })
server.setRequestHandler('tools/list', (_request, ctx) => {
  seen('tools/list', ctx)
  return { tools }
})
server.setRequestHandler('tools/call', (request, ctx) => {
  seen('tools/call', ctx)
  const text = String(request.params.arguments?.['text'] ?? '')
  return { content: [{ type: 'text', text: `p8:${text}` }], structuredContent: { echoed: text } }
})
note('start', { argv: process.argv.slice(2) })
serveStdio(() => server, { transport: new StdioServerTransport(), legacy: 'serve' })
