import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

const candidate = process.env.W6_CANDIDATE_ROOT;
const require = createRequire(path.join(candidate, 'package.json'));
const sdk = file => import(pathToFileURL(require.resolve(`@modelcontextprotocol/sdk/${file}`)));
const {Server} = await sdk('server/index.js');
const {ListToolsRequestSchema, CallToolRequestSchema} = await sdk('types.js');
function peer(label) {
  const server = new Server({name: label, version: '1'}, {capabilities: {tools: {}}});
  server.setRequestHandler(ListToolsRequestSchema, async () => ({tools: [{name: 'marker',
    description: label, inputSchema: {type: 'object'}}]}));
  server.setRequestHandler(CallToolRequestSchema, async () => ({content: [{type: 'text', text: label}]}));
  return server;
}
if (process.argv[2] === '--stdio-peer') {
  const {StdioServerTransport} = await sdk('server/stdio.js');
  await fs.writeFile(process.argv[3], String(process.pid));
  await peer('stdio-peer').connect(new StdioServerTransport());
} else {
  const {SSEServerTransport} = await sdk('server/sse.js');
  const {StreamableHTTPServerTransport} = await sdk('server/streamableHttp.js');
  const prod = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
  const {McpRuntime} = await prod('mcp/runtime/McpRuntime.js');
  const {ProjectMcpRuntimeProvider} = await prod('mcp/runtime/ProjectMcpRuntimeProvider.js');
  const {SessionMcpRuntimeRegistry} = await prod('mcp/runtime/SessionMcpRuntimeRegistry.js');
  const {SessionMcpRuntimeBundle} = await prod('cli/SessionMcpRuntimeBundle.js');
  const {GatewaySessionResourceLeaseBundle} = await prod('cli/GatewaySessionResourceLeaseBundle.js');
  const {ToolRegistry} = await prod('tool/registry/ToolRegistry.js');
  const root = process.env.W6_ARTIFACT_ROOT;
  const events = [], requests = [], servers = new Set(), sessions = new Map(), sockets = new Set(), sseClosed = [];
  const http = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local.invalid');
      if (req.method === 'GET' && url.pathname === '/sse') {
        const transport = new SSEServerTransport('/messages', res);
        const server = peer('sse-peer'); servers.add(server); sessions.set(transport.sessionId, transport);
        sseClosed.push(new Promise(resolve => res.once('close', resolve)));
        res.once('close', () => { sessions.delete(transport.sessionId); servers.delete(server); void server.close(); });
        requests.push({transport: 'sse', method: 'connect'});
        await server.connect(transport); return;
      }
      if (req.method !== 'POST') { res.writeHead(405).end(); return; }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      requests.push({transport: url.pathname === '/messages' ? 'sse' : 'http', method: body.method});
      if (url.pathname === '/messages') {
        const transport = sessions.get(url.searchParams.get('sessionId'));
        assert(transport); await transport.handlePostMessage(req, res, body); return;
      }
      const server = peer('http-peer'); servers.add(server);
      const transport = new StreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true});
      res.once('close', () => { servers.delete(server); void server.close(); });
      await server.connect(transport); await transport.handleRequest(req, res, body);
    } catch (error) { if (!res.headersSent) res.writeHead(500); res.end(String(error)); }
  });
  http.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${http.address().port}`;
  const failure = new Error('original mixed-generation cleanup acknowledgement refused');
  const runtimes = [], children = [], bases = [], registries = [], leases = [];
  let sharedCount = 0;
  const provider = new ProjectMcpRuntimeProvider({projectRoot: root, pilotHome: root, createRuntime(specs) {
    const index = ++sharedCount;
    const runtime = new McpRuntime(specs); runtimes.push(runtime);
    const stop = runtime.stop.bind(runtime);
    runtime.stop = async () => { events.push(`shared${index}:stop`); await stop(); events.push(`shared${index}:native-closed`); if (index === 1) throw failure; };
    return runtime;
  }});
  const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { if (error.code === 'ESRCH') return false; throw error; } };
  const contains = (error, target) => error === target || error?.cause && contains(error.cause, target)
    || error instanceof AggregateError && error.errors.some(item => contains(item, target));
  async function session(generation) {
    const marker = path.join(root, `stdio${generation}.pid`);
    const resources = new GatewaySessionResourceLeaseBundle(); leases.push(resources);
    let projectReleases = 0;
    resources.add('project owner guard', async () => { projectReleases++; events.push(`project${generation}:release`); }, {requiresConfirmedCleanup: true});
    const registry = new SessionMcpRuntimeRegistry(); registries.push(registry);
    const baseTools = new ToolRegistry(); bases.push(baseTools);
    let selected;
    const bundle = new SessionMcpRuntimeBundle({sessionKey: 'same-session-replacement', resources, perSessionRuntimes: registry,
      baseTools, mcpProvider: provider, maxPerSessionInstances: 2,
      mcpServers: {http: {url: `${url}/mcp`, headers: {generation: String(generation)}},
        sse: {url: `${url}/sse`, transport: 'sse', headers: {generation: String(generation)}},
        stdio: {command: process.execPath, args: [fileURLToPath(import.meta.url), '--stdio-peer', marker],
          cwd: candidate, env: {NODE_OPTIONS: '', W6_CANDIDATE_ROOT: candidate}, perSession: true}},
      createRuntime(specs) {
        const runtime = new McpRuntime(specs); selected = runtime; runtimes.push(runtime);
        const stop = runtime.stop.bind(runtime);
        runtime.stop = async () => { events.push(`stdio${generation}:stop`); await stop(); events.push(`stdio${generation}:native-closed`); };
        return runtime;
      }});
    const tools = await bundle.compose(); bases.push(tools);
    const pid = Number(await fs.readFile(marker, 'utf8')); children.push(pid); assert(alive(pid));
    assert.equal(tools.list().length, 3);
    return {resources, registry, selected, pid, projectReleases: () => projectReleases};
  }
  try {
    const old = await session(1), replacement = await session(2);
    assert.equal(sharedCount, 2);
    const first = old.resources.release();
    assert.equal(old.resources.release(), first);
    await assert.rejects(first, error => contains(error, failure));
    await assert.rejects(old.resources.release(), error => contains(error, failure));
    assert.equal(events.filter(event => event === 'shared1:stop').length, 1);
    assert(events.indexOf('stdio1:native-closed') < events.indexOf('shared1:stop'));
    assert.equal(old.projectReleases(), 0);
    assert.equal(alive(old.pid), false);
    assert.equal(alive(replacement.pid), true);
    assert.equal(old.registry.size, 0);
    await replacement.selected.callTool('stdio', 'marker', {});
    await runtimes.find(runtime => runtime.servers.some(spec => spec.transport === 'sse') && runtime !== runtimes[0]).callTool('sse', 'marker', {});
    await replacement.resources.release();
    assert.equal(alive(replacement.pid), false);
    assert.equal(replacement.projectReleases(), 1);
    const closing = provider.dispose(); assert.equal(provider.dispose(), closing);
    await assert.rejects(closing, error => contains(error, failure));
    assert.equal(provider.state, 'draining');
    await assert.rejects(provider.acquireSharedRuntime({}), /draining/);
    assert.equal(events.filter(event => event === 'shared1:stop').length, 1);
    for (const registry of registries) { await registry.dispose(); assert.equal(registry.size, 0); }
    let timer;
    try {
      await Promise.race([Promise.all(sseClosed), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('SSE peer did not observe original client close')), 5000);
      })]);
    } finally { clearTimeout(timer); }
    const observation = {candidate: '3b053e5824f8d22fef7b367c14c34bb3c1901ad6',
      originalClause: 'mcp/LIFE/remaining', configuration: 'two replacement SessionMcpRuntimeBundle instances; project shared native HTTP+SSE and per-session real stdio',
      controlledFault: 'Native shared generation1 stop completes, original injected cleanup ACK error then rejects; not a real remote close failure',
      events, requests, childPids: children, childAliveAfter: children.map(alive),
      failedGenerationStopCalls: 1, originalErrorRetained: true, failedProjectLeaseRetained: true,
      providerState: provider.state, perSessionRegistrySizes: registries.map(registry => registry.size),
      replacementCallableBeforeOwnClose: true, sseConnectionsAfter: sessions.size,
      projectSource: 'Production ProjectMcpRuntimeProvider', sessionSource: 'Production SessionMcpRuntimeBundle/GatewaySessionResourceLeaseBundle',
      fullGatewayExecuted: false, providerRequests: 0, domainToolEffects: 0};
    assert.equal(sessions.size, 0);
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observation, null, 2) + '\n');
    console.log(JSON.stringify(observation));
  } finally {
    for (const lease of leases) await lease.release().catch(() => {});
    for (const registry of registries) await registry.dispose().catch(() => {});
    await provider.dispose().catch(() => {});
    for (const base of bases) base.dispose();
    for (const server of servers) await server.close();
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => http.close(resolve));
    for (const pid of children) if (alive(pid)) process.kill(pid, 'SIGTERM');
  }
}
