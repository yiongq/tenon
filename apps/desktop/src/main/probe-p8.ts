// PROBE (probe/packaging-p8, never merged): the in-app half of packaging P8, (b) keyring, (c) the
// sandboxed remote-debugging launch, (h) denyWrite on the application dir and (k) the connector.
// It does nothing unless the workflow has put <userData>/p8-trigger.json there; it then writes
// <userData>/p8-result.json and leaves the app running (the workflow ends it with SIGTERM, which
// also tests the quit path with a connector up). It reads no credential and uses no test seam.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { toolOutputDirFor } from '@tenon-app/kernel'
import type { AbsolutePath } from '@tenon-app/kernel'
import type { createDesktopHost } from './host/index.js'
import { sandboxPathsFor } from './host/sandbox-config.js'
import type { DesktopMcp } from './mcp/controller.js'

type ProbeHost = Awaited<ReturnType<typeof createDesktopHost>>
type Section = Record<string, unknown>

interface Trigger {
  /** A folder the sandboxed commands may write: on macOS the one that holds Tenon.app. */
  readonly workspace: string
  /** New files that sit inside the application dir; a write to them must be refused. */
  readonly denied: readonly string[]
  /** The id of the connector the workflow wrote into config.json (a stdio stub). */
  readonly connector?: string
  /** Start the app itself inside the sandbox, one after the other, through `sh -c`. */
  readonly launches?: readonly Launch[]
}

interface Launch {
  /** c5 (with a remote debugging port) or c6 (without). */
  readonly id: string
  readonly exe: string
  readonly userDataDir: string
  /** null: no --remote-debugging-port. */
  readonly port: number | null
}

const message = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error)

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function section(work: () => unknown): Promise<unknown> {
  try {
    return await work()
  } catch (error) {
    return { error: message(error) }
  }
}

async function within<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${what}: no answer in ${ms} ms`)), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

function drain(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text()
}

/** Reads a child's stream in the background, handing each piece of text to `add`. */
function collect(stream: ReadableStream<Uint8Array>, add: (text: string) => void): void {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  void (async () => {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- reading a stream
      const chunk = await reader.read().catch(() => ({ done: true, value: undefined }))
      if (chunk.done) return
      add(decoder.decode(chunk.value, { stream: true }))
    }
  })()
}

/** What `curl http://127.0.0.1:<port>/json/version` would say, from this process. */
function debugPort(port: number): Promise<Section> {
  return new Promise((resolve) => {
    const request = get(
      { host: '127.0.0.1', port, path: '/json/version', timeout: 2_000 },
      (response) => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', (chunk: string) => {
          if (body.length < 600) body += chunk
        })
        response.on('end', () =>
          resolve({ listening: true, status: response.statusCode, body: body.slice(0, 600) }),
        )
      },
    )
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', (error) => resolve({ listening: false, error: message(error) }))
  })
}

function nativeSection(): Promise<Section> {
  return (async () => {
    const require = createRequire(import.meta.url)
    const out: Section = {}
    out['sqlite'] = await section(async () => {
      const mod = (await import('better-sqlite3')) as unknown as {
        default: new (path: string) => {
          prepare(sql: string): { get(): unknown }
          close(): void
        }
      }
      const db = new mod.default(':memory:')
      try {
        return {
          resolved: require.resolve('better-sqlite3'),
          row: db.prepare('select sqlite_version() as version, 1 + 1 as two').get(),
        }
      } finally {
        db.close()
      }
    })
    out['keyring'] = await section(async () => {
      const mod = (await import('@napi-rs/keyring')) as unknown as {
        Entry: new (service: string, user: string) => unknown
      }
      // Construct only: no get, set or delete, so no keychain item is read or written.
      const made = new mod.Entry('tenon-probe-p8-service', 'tenon-probe-p8-account')
      return {
        resolved: require.resolve('@napi-rs/keyring'),
        exports: Object.keys(mod).toSorted(),
        constructed: made !== null && typeof made === 'object',
      }
    })
    return out
  })()
}

/** Real commands through the real wrapper, as the Bash tool sends them. */
async function commandsSection(
  host: ProbeHost,
  trigger: Trigger,
  sessionId: string,
): Promise<Section> {
  const workspace = trigger.workspace as AbsolutePath
  const env = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: homedir() }
  const run = async (id: string, script: string): Promise<Section> => {
    const commandId = `p8-${id}`
    try {
      host.sandbox.beforeWrap({ commandId, sessionId, hosts: [] })
      const wrapped = await host.sandbox.wrap({
        commandId,
        argv: ['/bin/sh', '-c', script],
        cwd: workspace,
        env,
        profile: 'workspace-write',
        workspace: [workspace],
      })
      const child = await host.process.spawn({
        argv: wrapped.argv,
        cwd: workspace,
        env: wrapped.env,
        stdio: 'pipe',
      })
      const [stdout, stderr, exit] = await within(
        Promise.all([drain(child.stdout), drain(child.stderr), child.exited]),
        30_000,
        id,
      )
      await host.sandbox.afterExit(commandId)
      const violations = await host.sandbox.violations(commandId)
      return {
        argv0: wrapped.argv[0],
        exit,
        stdout: stdout.slice(0, 400),
        stderr: stderr.slice(0, 400),
        violations: violations.map((one) => ({ kind: one.kind, target: one.target ?? null })),
      }
    } catch (error) {
      return { error: message(error) }
    }
  }
  const out: Section = { workspace }
  out['echo'] = await run('echo', 'echo ok')
  // Allowed: inside the workspace, next to the application.
  const sibling = join(workspace, 'p8-sibling.txt')
  out['writeSibling'] = await run('sibling', `echo x > ${sibling} && echo wrote-sibling`)
  out['siblingExists'] = existsSync(sibling)
  // Must be refused: inside the application dir, which the workspace holds.
  const denied: Section[] = []
  for (const [index, target] of trigger.denied.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- one command at a time, on purpose
    const result = await run(`denied-${index}`, `( echo x > ${target} ) 2>&1; echo exit=$?`)
    const created = existsSync(target)
    if (created) rmSync(target, { force: true })
    denied.push({ target, ...result, created })
  }
  out['denied'] = denied
  return out
}

const shellQuote = (text: string): string => `'${text.replaceAll("'", "'\\''")}'`

/**
 * The app itself, started inside its own sandbox. The sandbox only takes a shell as argv[0], so it
 * goes through `sh -c '<app> <flags>'`, the way the Bash tool would send it. With a port, the port is
 * polled; without one, the child gets 30 s to start or die. Everything the child says and the sandbox
 * reports is recorded; the child's own log is read by the workflow (it knows where the folder is).
 */
async function sandboxedLaunch(
  host: ProbeHost,
  trigger: Trigger,
  launch: Launch,
  sessionId: string,
): Promise<Section> {
  const workspace = trigger.workspace as AbsolutePath
  const commandId = `p8-launch-${launch.id}`
  const env: Record<string, string> = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: homedir() }
  for (const name of ['DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR']) {
    const value = process.env[name]
    if (value !== undefined) env[name] = value
  }
  const script = [
    shellQuote(launch.exe),
    ...(launch.port === null ? [] : [`--remote-debugging-port=${launch.port}`]),
    `--user-data-dir=${shellQuote(launch.userDataDir)}`,
  ].join(' ')
  const result: Section = { id: launch.id, script }
  let wrapped: { argv: string[]; env: Record<string, string> }
  try {
    host.sandbox.beforeWrap({ commandId, sessionId, hosts: [] })
    wrapped = await host.sandbox.wrap({
      commandId,
      argv: ['/bin/sh', '-c', script],
      cwd: workspace,
      env,
      profile: 'workspace-write',
      workspace: [workspace],
    })
  } catch (error) {
    // The sandbox said no before anything started: that is the result.
    result['refused'] = message(error)
    return result
  }
  const child = await host.process.spawn({
    argv: wrapped.argv,
    cwd: workspace,
    env: wrapped.env,
    stdio: 'pipe',
  })
  result['wrappedArgv0'] = wrapped.argv[0]
  result['pid'] = child.pid
  let stdout = ''
  let stderr = ''
  collect(child.stdout, (text) => {
    if (stdout.length < 2_000) stdout += text
  })
  collect(child.stderr, (text) => {
    if (stderr.length < 2_000) stderr += text
  })
  const state: { exited: { code: number | null; signal: string | null } | null } = { exited: null }
  void child.exited.then((value) => {
    state.exited = value
  })
  const started = Date.now()
  if (launch.port !== null) {
    // Up to 45 s for the port: the first answer wins; a child that is already gone stops the wait.
    let port: Section = { listening: false }
    while (Date.now() - started < 45_000) {
      // oxlint-disable-next-line no-await-in-loop -- poll
      port = await debugPort(launch.port)
      if (port['listening'] === true || state.exited !== null) break
      // oxlint-disable-next-line no-await-in-loop -- poll
      await pause(1_000)
    }
    result['port'] = port
  } else {
    // No port to ask: give it 30 s, or until it is gone.
    while (Date.now() - started < 30_000 && state.exited === null) {
      // oxlint-disable-next-line no-await-in-loop -- poll
      await pause(1_000)
    }
  }
  result['waitedMs'] = Date.now() - started
  result['exitedBeforeKill'] = state.exited
  if (state.exited === null) {
    await child.kill('SIGTERM').catch(() => undefined)
    const ended = await within(child.exited, 15_000, 'child exit after SIGTERM').catch(() => null)
    if (ended === null) {
      await child.kill('SIGKILL').catch(() => undefined)
      result['afterSigkill'] = await within(child.exited, 10_000, 'child exit after SIGKILL').catch(
        (error: unknown) => ({ error: message(error) }),
      )
    }
    result['afterSigterm'] = ended
  }
  result['stdout'] = stdout.slice(0, 1_500)
  result['stderr'] = stderr.slice(0, 1_500)
  await host.sandbox.afterExit(commandId).catch(() => undefined)
  result['violations'] = (await host.sandbox.violations(commandId).catch(() => []))
    .slice(0, 20)
    .map((one) => ({ kind: one.kind, target: one.target ?? null, line: one.line.slice(0, 200) }))
  if (launch.port !== null) result['portAfterEnd'] = await debugPort(launch.port)
  return result
}

/** The stub connector: connected, its tools, one call whose result has an output schema. */
async function connectorSection(mcp: DesktopMcp, id: string): Promise<Section> {
  const out: Section = { id }
  const started = Date.now()
  let status = mcp.pool.status().find((one) => one.serverId === id)
  while (Date.now() - started < 90_000) {
    if (status !== undefined && (status.phase === 'connected' || status.phase === 'error')) break
    // oxlint-disable-next-line no-await-in-loop -- poll
    await pause(1_000)
    status = mcp.pool.status().find((one) => one.serverId === id)
  }
  out['waitedMs'] = Date.now() - started
  out['status'] =
    status === undefined
      ? null
      : {
          phase: status.phase,
          stopReason: status.stopReason,
          error: status.error,
          era: status.era,
          protocolVersion: status.protocolVersion,
          tools: status.tools?.map((tool) => tool.originalName) ?? null,
        }
  if (status?.phase !== 'connected') return out
  out['call'] = await section(async () => {
    const source = mcp.pool.routes().find((one) => one.serverId === id)
    if (source === undefined) return { error: 'no route for the connector' }
    const result = await within(
      source.connection.callTool('echo', { text: 'p8' }),
      30_000,
      'tools/call',
    )
    return {
      isError: result.isError ?? false,
      structuredContent: result.structuredContent ?? null,
      content: result.content,
    }
  })
  return out
}

export async function runP8Probe(q: {
  readonly userData: string
  readonly host: ProbeHost
  readonly mcp: DesktopMcp
  readonly isPackaged: boolean
}): Promise<void> {
  const triggerPath = join(q.userData, 'p8-trigger.json')
  if (!existsSync(triggerPath)) return
  const result: Section = { probe: 'p8', at: new Date().toISOString() }
  try {
    const trigger = JSON.parse(readFileSync(triggerPath, 'utf8')) as Trigger
    result['trigger'] = trigger
    result['app'] = {
      isPackaged: q.isPackaged,
      resourcesPath: process.resourcesPath,
      execPath: process.execPath,
      platform: process.platform,
      arch: process.arch,
      versions: { electron: process.versions['electron'], node: process.versions.node },
      argv: process.argv,
      runAsNodeEnv: process.env['ELECTRON_RUN_AS_NODE'] ?? null,
    }
    result['native'] = await section(nativeSection)
    result['sandbox'] = await section(async () => {
      const outcome = await within(q.host.sandbox.start().outcome, 90_000, 'sandbox startup')
      const view = q.host.sandbox.view()
      const paths = sandboxPathsFor({
        isPackaged: q.isPackaged,
        resourcesPath: process.resourcesPath,
        platform: process.platform === 'darwin' ? 'darwin' : 'linux',
        arch: process.arch,
      })
      // The workspace is only accepted as one of a session's folders (spec 04 读法 35): make this
      // one a session of its own, with its tool-output folder, as the session service would.
      const sessionId = randomUUID()
      mkdirSync(toolOutputDirFor(q.host.identity.profileDir as AbsolutePath, sessionId), {
        recursive: true,
      })
      q.host.sandbox.bindSessionFolders((id) =>
        Promise.resolve(id === sessionId ? [trigger.workspace as AbsolutePath] : []),
      )
      return {
        state: outcome.state,
        posture: view.posture,
        reasons: view.reasons,
        helpers: paths.helpers,
        srtPackageDir: paths.srtPackageDir,
        commands: await commandsSection(q.host, trigger, sessionId),
        launches: await section(async () => {
          const launches: Section = {}
          for (const launch of trigger.launches ?? []) {
            // One instance at a time: each child is gone before the next starts.
            // oxlint-disable-next-line no-await-in-loop -- sequential, on purpose
            launches[launch.id] = await section(() =>
              sandboxedLaunch(q.host, trigger, launch, sessionId),
            )
          }
          return launches
        }),
      }
    })
    if (trigger.connector !== undefined) {
      const id = trigger.connector
      result['connector'] = await section(() => connectorSection(q.mcp, id))
    }
  } catch (error) {
    result['fatal'] = message(error)
  } finally {
    result['finishedAt'] = new Date().toISOString()
    const text = JSON.stringify(result, null, 2)
    // Written in one piece: the workflow waits for the final name to appear.
    writeFileSync(join(q.userData, 'p8-result.json.tmp'), text)
    renameSync(join(q.userData, 'p8-result.json.tmp'), join(q.userData, 'p8-result.json'))
  }
}
