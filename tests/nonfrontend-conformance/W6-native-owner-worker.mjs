import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'node:http';
import { syncBuiltinESMExports, createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { WebSocketServer } from 'ws';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.ts';
import { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.ts';
import { RemoteGateway } from '../../src/gateway/client/RemoteGateway.ts';
import { createPilotDeckClient } from '../../packages/sdk/src/index.ts';
import { createProjectId } from '../../src/pilot/paths.ts';
import { parseReloadConfigResult } from '../../src/gateway/protocol/reloadConfigResult.ts';
import { ProjectRuntimeRegistry } from '../../src/cli/ProjectRuntimeRegistry.ts';
import { ProjectRuntimeResourcesBundle } from '../../src/cli/ProjectRuntimeResourcesBundle.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';
import { recordPluginDeletionParticipantStage, resolvePluginDeletionParticipantDatabase } from '../../src/cli/PluginDeletionParticipant.ts';

const root = process.env.W6_OWNER_SCENE;
const mode = process.argv[2];
const project = path.join(root, 'project');
const pilotHome = path.join(root, 'pilot-home');
const target = path.join(pilotHome, 'plugins/demo');
const sdkPath = path.join(root, 'sdk');
const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
for (const dir of [project, pilotHome, target, sdkPath]) fs.mkdirSync(dir, { recursive: true });
for (const dir of [project, pilotHome]) fs.writeFileSync(path.join(dir, 'pilotdeck.yaml'), config);
const projectRegistration = path.join(pilotHome, 'projects', createProjectId(project));
fs.mkdirSync(projectRegistration, { recursive: true }); fs.writeFileSync(path.join(projectRegistration, '.cwd'), project);
fs.writeFileSync(path.join(project, 'sample.txt'), 'original sample');
fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify({ name: 'demo' }));
fs.writeFileSync(path.join(target, 'plugin.json'), JSON.stringify({ name: 'demo', version: '1' }));
fs.writeFileSync(path.join(pilotHome, 'plugins.json'), JSON.stringify({ demo: { enabled: true } }));
fs.writeFileSync(path.join(sdkPath, 'plugin.json'), JSON.stringify({ name: mode === 'sdk-conflict' ? 'demo' : 'sdk', version: '1' }));
fs.mkdirSync(path.join(sdkPath, 'commands'), { recursive: true });
fs.writeFileSync(path.join(sdkPath, 'commands/held.md'), '---\ndescription: Original SDK command\n---\nORIGINAL_SDK_COMMAND');
const model = new ChainModel(async function* () {
  assert.equal(mode, 'sdk-client');
  yield { type: 'text_delta', text: 'SDK_OWNER_CONFIRMED' };
  yield { type: 'message_end', finishReason: 'stop' };
});
let local;
const active = mode.startsWith('active-') || mode === 'mcp-cleanup-failure';
const gate = () => { let release; const promise = new Promise(done => { release = done; }); return { promise, release }; };
const entered = gate(), held = gate(), stopping = gate(), stopHeld = gate();
const effects = { tools: 0, routers: 0, mcp: 0, stops: 0, disposals: 0, hooks: 0 };
let hookServer;
const businessPath = path.join(root, 'business'); fs.mkdirSync(businessPath, { recursive: true });
if (active) {
  hookServer = createServer((request, response) => { effects.hooks++; response.end('{}'); });
  await new Promise(done => hookServer.listen(0, '127.0.0.1', done));
  if (mode === 'active-router') for (const dir of [project, pilotHome]) fs.writeFileSync(path.join(dir, 'pilotdeck.yaml'),
    config.replace('router: { enabled: false, stats: { enabled: false } }', 'router: { enabled: true, customRouter: { extensionId: business-router }, tokenSaver: { enabled: false }, stats: { enabled: false } }'));
}
const businessPlugin = { name: 'business', path: businessPath, source: 'builtin', manifest: { name: 'business' },
  hooksConfig: { UserPromptSubmit: [{ hooks: [{ type: 'http', url: `http://127.0.0.1:${hookServer?.address().port ?? 1}` }] }] },
  outputStyles: [{ name: 'business:local', path: path.join(businessPath, 'local.md'), frontmatter: {}, content: 'ORIGINAL_BUSINESS_STYLE' }],
  toolContributions: [{ tools: [{ name: 'held_business', description: 'Held business tool', kind: 'native',
    inputSchema: { type: 'object', properties: {} }, isReadOnly: () => true, isConcurrencySafe: () => true,
    async execute() { effects.tools++; if (mode === 'active-tool') { entered.release(); await held.promise; }
      return { content: [{ type: 'text', text: 'BUSINESS_TOOL_DONE' }] }; } }] }],
  routerContributions: [{ id: 'business-router', createCustomRouter: () => ({ id: 'business-router', async decide() {
    effects.routers++; if (mode === 'active-router') { entered.release(); await held.promise; } return undefined;
  } }) }],
  ...(mode === 'active-mcp' || mode === 'mcp-cleanup-failure' ? { mcpServers: { business: { command: 'local-fixture', perSession: true } } } : {}),
  async dispose() { effects.disposals++; },
};
const activeModel = new ChainModel(async function* (request, index) {
  assert.match(request.systemPrompt, /ORIGINAL_BUSINESS_STYLE/);
  if (index === 1 && mode !== 'active-router') {
    const name = mode === 'active-mcp' ? 'mcp__business__held' : 'held_business';
    assert.ok(request.tools.some(tool => tool.name === name));
    yield { type: 'tool_call_start', id: 'business-call', name };
    yield { type: 'tool_call_end', toolCall: { id: 'business-call', name, input: {} } };
    yield { type: 'message_end', finishReason: 'tool_call' };
  } else { yield { type: 'text_delta', text: 'BUSINESS_DONE' }; yield { type: 'message_end', finishReason: 'stop' }; }
});
try {
  local = createLocalGateway({ projectRoot: project, pilotHome, builtinPlugins: active ? [businessPlugin] : [],
    ...(active ? { mcpRuntimeFactory: specs => ({
      async start() { return specs.map(spec => ({ serverId: spec.id, status: 'ready' })); },
      async stop() { effects.stops++; stopping.release(); if (mode === 'active-mcp') await stopHeld.promise;
        if (mode === 'mcp-cleanup-failure') throw new Error('original MCP stop failed'); },
      async listAllTools() { return specs.map(spec => ({ serverId: spec.id, toolName: 'held', wireName: `mcp__${spec.id}__held`,
        description: 'Held MCP', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } })); },
      getServerInfo() { return { transport: 'stdio', cwd: project }; },
      async callTool() { effects.mcp++; entered.release(); await held.promise; return { content: [{ type: 'text', text: 'MCP_DONE' }] }; },
    }) } : {}),
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'false' },
    __testModelFactory: () => active ? activeModel : model });
  await local.ready;
  const runtime = local.registry.resolve(project);
  await runtime.pluginRuntime.refresh();
  if (mode === 'authority') {
    process.send({ event: 'admitted', pid: process.pid });
    process.once('message', async message => {
      assert.equal(message.command, 'release');
      try { await local.dispose(); process.send({ event: 'released' }); process.disconnect(); }
      catch (error) { console.error(error); process.exitCode = 1; process.disconnect(); }
    });
  } else if (active || mode === 'catalog') {
    const databasePath = resolvePluginDeletionParticipantDatabase();
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    const database = new DatabaseSync(databasePath);
    database.exec('CREATE TABLE owner(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
    const identities = createRequire(import.meta.url)('../../ui/server/utils/processIdentity.cjs');
    database.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify({ token: 'business-web', state: 'active',
      identity: identities.getProcessIdentity(process.pid) })); database.close();
    const binding = { operationId: mode, pluginName: 'demo', pluginPath: target, managedRoot: path.dirname(target) };
    const caller = { scope: {} };
    let server, client, wire, remote;
    if (active) {
      server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
      server.on('connection', socket => new GatewayWsConnection({ onMessage: handler => socket.on('message', data => handler(String(data))),
        onClose: handler => socket.on('close', handler), sendText: text => socket.send(text), close: (code, reason) => socket.close(code, reason),
      }, { token: 'business', serverVersion: 'source', gateway: local.gateway }));
      await new Promise(done => server.once('listening', done));
      const url = `ws://127.0.0.1:${server.address().port}`;
      client = createPilotDeckClient({ gatewayUrl: url, authToken: 'business', projectKey: project, cwd: project });
      wire = new GatewayWsClient({ url, token: 'business', clientName: 'sdk' }); await wire.connect(); remote = new RemoteGateway(wire);
    }
    const nativeRead = fsp.readFile;
    try {
      let operation, session, catalogResult;
      if (mode === 'catalog') {
        const scan = path.join(project, '.pilotdeck/commands/catalog.md'); fs.mkdirSync(path.dirname(scan), { recursive: true });
        fs.writeFileSync(scan, 'ORIGINAL_CATALOG');
        fsp.readFile = async function(file, ...args) { if (String(file) === scan) { entered.release(); await held.promise; }
          return nativeRead.call(this, file, ...args); }; syncBuiltinESMExports();
        operation = local.gateway.commandsList({ projectKey: project });
      } else {
        session = await client.sessions.create();
        const query = client.query('Execute the selected business operation', { sessionId: session.id,
          outputStyle: 'business:local', permissionMode: 'bypassPermissions', maxTurns: 3 });
        operation = (async () => { for await (const event of query) {} return query.result(); })();
        if (mode === 'mcp-cleanup-failure') await operation;
      }
      if (mode !== 'mcp-cleanup-failure') await entered.promise;
      const before = local.registry.extensionActivationFacts();
      const observed = before.stillBoundScopes.find(scope => mode === 'catalog' ? scope.kind === 'catalog' : scope.id === session.id);
      assert.ok(observed); assert.equal(observed.readiness, 'active');
      if (active) {
        assert.equal(observed.outputStyle.status, 'selected'); assert.equal(observed.outputStyle.name, 'business:local');
        assert.ok(observed.hooks.some(hook => hook.event === 'UserPromptSubmit' && hook.handlers === 1));
        assert.equal(effects.hooks, 1);
        const wireFacts = (await remote.reloadConfig()).activation.extensions;
        assert.deepEqual(wireFacts.stillBoundScopes.find(scope => scope.id === session.id), observed);
        const malformed = { reloaded: true, activation: { status: 'deferred', restartRequired: false, extensions: structuredClone(wireFacts) } };
        malformed.activation.extensions.stillBoundScopes[0].hooks[0].handlers = 'ready';
        assert.throws(() => parseReloadConfigResult(malformed), /invalid extension binding facts/);
      }
      recordPluginDeletionParticipantStage(databasePath, 'business-web', binding, 'prepared');
      let settled = false;
      const beginning = local.gateway.beginPluginDeletion({ version: 1, ...binding }, caller);
      void beginning.then(() => { settled = true; });
      await new Promise(done => setTimeout(done, 40)); assert.equal(settled, false); assert.equal(effects.disposals, 0);
      held.release(); catalogResult = await operation;
      if (mode === 'catalog') {
        const projected = [...(catalogResult.builtIn ?? []), ...(catalogResult.custom ?? [])];
        assert.ok(projected.some(command => command.name === '/catalog'), 'catalog must project the exact non-empty command name');
      }
      if (active) {
        const closing = local.gateway.closeSession({ sessionKey: session.id }).then(() => undefined, error => error);
        if (mode === 'active-mcp') {
          await stopping.promise; await new Promise(done => setTimeout(done, 40));
          assert.equal(settled, false); assert.equal(effects.disposals, 0);
          assert.equal(local.registry.extensionActivationFacts().stillBoundScopes.find(scope => scope.id === session.id).readiness, 'releasing');
          stopHeld.release();
        }
        const closeError = await closing;
        if (mode === 'mcp-cleanup-failure') {
          assert.ok(closeError instanceof Error);
          const facts = local.registry.extensionActivationFacts();
          const retained = facts.stillBoundScopes.find(scope => scope.id === session.id);
          assert.ok(retained, 'Original MCP cleanup failure must retain the plugin/session binding');
          assert.equal(retained.readiness, 'releasing');
          assert.equal(effects.disposals, 0); assert.equal(effects.stops, 1);
          const unknown = await beginning; assert.equal(unknown.status, 'result_unknown');
          assert.throws(() => local.registry.resolve(project), /fenced|unconfirmed|unknown/);
          assert.ok(await local.dispose().catch(error => error) instanceof Error);
          assert.equal(effects.disposals, 0); assert.equal(effects.stops, 1);
          process.send({ event: 'verified', mode, effects, retained: facts }); process.disconnect();
        }
        else assert.equal(closeError, undefined);
      }
      if (mode !== 'mcp-cleanup-failure') {
      const permit = await beginning; assert.equal(permit.status, 'permitted');
      assert.equal(local.registry.extensionActivationFacts().stillBoundScopes.length, 0);
      if (active) { assert.equal(effects.disposals, 1); assert.ok(effects.tools + effects.routers + effects.mcp > 0); }
      recordPluginDeletionParticipantStage(databasePath, 'business-web', binding, 'stopped');
      recordPluginDeletionParticipantStage(databasePath, 'business-web', binding, 'mutating');
      fs.rmSync(target, { recursive: true }); fs.writeFileSync(path.join(pilotHome, 'plugins.json'), '{}');
      recordPluginDeletionParticipantStage(databasePath, 'business-web', binding, 'deleted');
      assert.equal((await local.gateway.finishPluginDeletion({ version: 1, operationId: binding.operationId,
        permitId: permit.permitId, outcome: 'deleted' }, caller)).status, 'released');
      recordPluginDeletionParticipantStage(databasePath, 'business-web', binding, 'released');
      await local.dispose(); process.send({ event: 'verified', mode, effects, before }); process.disconnect();
      }
    } finally {
      held.release(); stopHeld.release(); fsp.readFile = nativeRead; syncBuiltinESMExports();
      await client?.close(); wire?.close();
      if (server) { for (const socket of server.clients) socket.terminate(); await new Promise(done => server.close(done)); }
      if (hookServer) await new Promise(done => hookServer.close(done));
    }
  } else if (mode === 'project-refresh') {
    const databasePath = resolvePluginDeletionParticipantDatabase();
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    const database = new DatabaseSync(databasePath);
    database.exec('CREATE TABLE owner(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
    const identities = createRequire(import.meta.url)('../../ui/server/utils/processIdentity.cjs');
    database.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify({ token: 'refresh-web', state: 'active',
      identity: identities.getProcessIdentity(process.pid) })); database.close();
    const binding = { operationId: 'refresh-owner', pluginName: 'demo', pluginPath: target, managedRoot: path.dirname(target) };
    const original = runtime.pluginRuntime.snapshot().find(plugin => plugin.name === 'demo'); assert.ok(original);
    let disposals = 0;
    original.dispose = async () => { disposals++; };
    const readFile = fsp.readFile;
    let entered, release;
    const entry = new Promise(done => { entered = done; }); const gate = new Promise(done => { release = done; });
    fsp.readFile = async function(file, ...args) {
      if (String(file) === path.join(target, 'plugin.json')) { entered(); await gate; }
      return readFile.call(this, file, ...args);
    };
    syncBuiltinESMExports();
    try {
      const refreshing = runtime.pluginRuntime.refresh().then(value => ({ value }), error => ({ error }));
      await entry;
      recordPluginDeletionParticipantStage(databasePath, 'refresh-web', binding, 'prepared');
      let settled = false; const caller = { scope: {} };
      const beginning = local.gateway.beginPluginDeletion({ version: 1, ...binding }, caller);
      void beginning.then(() => { settled = true; });
      await new Promise(done => setTimeout(done, 40)); assert.equal(settled, false); assert.equal(disposals, 0);
      release(); await refreshing;
      const permit = await beginning; assert.equal(permit.status, 'permitted'); assert.equal(disposals, 1);
      recordPluginDeletionParticipantStage(databasePath, 'refresh-web', binding, 'stopped');
      recordPluginDeletionParticipantStage(databasePath, 'refresh-web', binding, 'cancelled');
      assert.equal((await local.gateway.finishPluginDeletion({ version: 1, operationId: binding.operationId,
        permitId: permit.permitId, outcome: 'cancelled' }, caller)).status, 'released');
      recordPluginDeletionParticipantStage(databasePath, 'refresh-web', binding, 'released');
      await local.dispose();
    } finally { release(); fsp.readFile = readFile; syncBuiltinESMExports(); }
    process.send({ event: 'verified', mode, disposals, modelRequests: model.requests.length }); process.disconnect();
  } else if (mode === 'custom-entry') {
    let modelAcquisitions = 0;
    const options = { fallbackProjectRoot: project, projectRoot: project, pilotHome, builtinPlugins: [],
      env: { ...process.env }, now: () => new Date(), permissionMode: 'default', permissionTimeoutMs: 1000,
      elicitationTimeoutMs: 1000, modelFactory: () => { modelAcquisitions++; return model; } };
    const unregistered = new ProjectRuntimeRegistry(options);
    assert.throws(() => unregistered.resolve(project), { code: 'result_unknown' });
    await unregistered.disposeSessionMcpRuntimes(); await unregistered.disposeProjectRuntimes(); assert.equal(modelAcquisitions, 0);
    const unregisteredResources = new ProjectRuntimeResourcesBundle(options);
    assert.throws(() => unregisteredResources.stage(), { code: 'result_unknown' });
    await unregisteredResources.dispose(); assert.equal(modelAcquisitions, 0);
    const authority = local.registry.options.pluginContributionAuthority;
    const enrolledResources = new ProjectRuntimeResourcesBundle({ ...runtime.resourcesBundle.options });
    const enrolled = enrolledResources.stage();
    assert.rejects(enrolled.pluginRuntime.refresh(), { code: 'result_unknown' });
    assert.throws(() => authority.assertOwnerCoverage([runtime.resourcesBundle]), { code: 'result_unknown' });
    await enrolledResources.dispose();
    authority.assertOwnerCoverage([runtime.resourcesBundle]);
    const unrelatedOwner = {};
    const releaseOwner = authority.retainOwner(unrelatedOwner);
    assert.throws(() => authority.assertOwnerCoverage([runtime.resourcesBundle]), { code: 'result_unknown' });
    assert.throws(() => authority.releaseAfterDrain(), { code: 'result_unknown' });
    releaseOwner(); authority.assertOwnerCoverage([runtime.resourcesBundle]);
    authority.sealDeletion(target, 'custom-fence');
    assert.throws(() => authority.retainOwner({}), { code: 'result_unknown' });
    authority.finishDeletion(target, 'custom-fence');
    await local.dispose();
    process.send({ event: 'verified', mode, modelAcquisitions }); process.disconnect();
  } else if (mode === 'sdk-client') {
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    server.on('connection', socket => new GatewayWsConnection({
      onMessage: handler => socket.on('message', data => handler(String(data))),
      onClose: handler => socket.on('close', handler), sendText: text => socket.send(text),
      close: (code, reason) => socket.close(code, reason),
    }, { token: 'local-sdk', serverVersion: 'source', gateway: local.gateway }));
    await new Promise(done => server.once('listening', done));
    const client = createPilotDeckClient({ gatewayUrl: `ws://127.0.0.1:${server.address().port}`, authToken: 'local-sdk', projectKey: project, cwd: project });
    let original, disposals = 0;
    const owned = local.registry.ownedSdkPlugins;
    const add = owned.add.bind(owned);
    owned.add = plugin => { original = plugin; plugin.dispose = async () => { disposals++; }; return add(plugin); };
    try {
      const session = await client.sessions.create();
      const query = client.query('/sdk:held', { sessionId: session.id, plugins: [{ type: 'local', path: sdkPath }], maxTurns: 1 });
      for await (const event of query) {}
      assert.equal((await query.result()).status, 'completed');
      assert.ok(original); assert.equal(local.registry.sdkSessionPlugins.get(session.id)[0], original);
      assert.equal(model.requests.length, 1); assert.match(JSON.stringify(model.requests[0].messages), /ORIGINAL_SDK_COMMAND/);
      assert.equal(disposals, 0);
      await client.close(); await local.dispose(); assert.equal(disposals, 1);
    } finally {
      await client.close(); for (const socket of server.clients) socket.terminate(); await new Promise(done => server.close(done));
    }
    process.send({ event: 'verified', mode, modelRequests: model.requests.length, disposals }); process.disconnect();
  } else if (mode === 'activation') {
    const otherProject = path.join(root, 'other-project');
    fs.mkdirSync(otherProject); fs.writeFileSync(path.join(otherProject, 'pilotdeck.yaml'), config);
    for (const selected of [project, otherProject]) {
      const registration = path.join(pilotHome, 'projects', createProjectId(selected));
      fs.mkdirSync(registration, { recursive: true }); fs.writeFileSync(path.join(registration, '.cwd'), selected);
    }
    const commands = path.join(target, 'commands'); fs.mkdirSync(commands);
    fs.writeFileSync(path.join(commands, 'held.md'), '---\ndescription: Held\n---\nORIGINAL_GLOBAL_COMMAND');
    await local.registry.setSdkSessionConfig('original', { plugins: [{ type: 'local', path: sdkPath }] }, project);
    await local.gateway.prepareSession({ sessionKey: 'original', projectKey: project, channelKey: 'api_server' });
    await local.gateway.prepareSession({ sessionKey: 'other', projectKey: otherProject, channelKey: 'api_server' });
    const before = local.registry.extensionActivationFacts();
    assert.equal(before.stillBoundScopes.length, 2);
    const originalBinding = before.stillBoundScopes.find(scope => scope.id === 'original');
    assert.ok(originalBinding.contributions.commands.includes('sdk:held'));
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    server.on('connection', socket => new GatewayWsConnection({
      onMessage: handler => socket.on('message', data => handler(String(data))),
      onClose: handler => socket.on('close', handler), sendText: text => socket.send(text),
      close: (code, reason) => socket.close(code, reason),
    }, { token: 'local-owner', serverVersion: 'source', gateway: local.gateway }));
    await new Promise(done => server.once('listening', done));
    const wire = new GatewayWsClient({ url: `ws://127.0.0.1:${server.address().port}`, token: 'local-owner', clientName: 'sdk' });
    try {
      await wire.connect();
      const remote = new RemoteGateway(wire);
      const result = await remote.reloadExtensions();
      assert.equal(result.reason, 'result_unknown'); assert.equal(result.activation.status, 'deferred');
      const facts = result.activation.extensions;
      assert.equal(facts.status, 'observed'); assert.equal(facts.complete, false);
      assert.equal(facts.runtimes.length, 2); assert.ok(facts.runtimes.every(item => item.state === 'retired'));
      assert.deepEqual(facts.stillBoundScopes.find(scope => scope.id === 'original'), originalBinding);
      assert.ok(facts.runtimes.every(item => typeof item.generationId === 'string' && Number.isInteger(item.pluginRevision)));
      const configResult = await remote.reloadConfig();
      assert.equal(configResult.activation.extensions.status, 'observed');
      assert.deepEqual(configResult.activation.extensions.stillBoundScopes.find(scope => scope.id === 'original'), originalBinding);
      const malformed = structuredClone(configResult); malformed.activation.extensions.stillBoundScopes[0].pluginRevision = 'project-id';
      assert.throws(() => parseReloadConfigResult(malformed), /invalid extension binding facts/);
      assert.equal(parseReloadConfigResult({ reloaded: true, activation: { status: 'deferred', restartRequired: false } }).activation.extensions, undefined);
      facts.stillBoundScopes[0].contributions.commands.length = 0;
      assert.ok(local.registry.extensionActivationFacts().stillBoundScopes[0].contributions.commands.length > 0);
      await local.gateway.closeSession({ sessionKey: 'original' }); await local.gateway.closeSession({ sessionKey: 'other' });
      assert.equal(local.registry.extensionActivationFacts().stillBoundScopes.length, 0);
      await local.dispose();
      fs.writeFileSync(path.join(root, 'activation.json'), JSON.stringify(result, null, 2));
    } finally {
      wire.close(); for (const socket of server.clients) socket.terminate();
      await new Promise(done => server.close(done));
    }
    process.send({ event: 'verified', mode, modelRequests: model.requests.length }); process.disconnect();
  } else {
    const originals = [];
    let disposals = 0;
    const cleanupFailure = new Error('Original SDK cleanup refusal');
    const owned = local.registry.ownedSdkPlugins;
    const originalAdd = owned.add.bind(owned);
    owned.add = plugin => {
      originals.push(plugin);
      const dispose = plugin.dispose;
      plugin.dispose = async () => {
        disposals++;
        await dispose?.call(plugin);
        if (mode === 'sdk-cleanup-failure') throw cleanupFailure;
      };
      return originalAdd(plugin);
    };
    const seed = () => local.gateway.seedReadState({ sessionKey: 'sdk-session', projectKey: project, channelKey: 'api_server',
      path: path.join(project, 'sample.txt'), mtime: 1, sdkSessionConfig: { plugins: [{ type: 'local', path: sdkPath }] } });
    if (mode === 'sdk-conflict') {
      await assert.rejects(seed(), { code: 'SDK_PLUGIN_NAME_CONFLICT' });
      assert.equal(originals.length, 1);
      assert.equal(local.registry.sdkSessionPlugins.has('sdk-session'), false);
      await local.dispose();
      assert.equal(disposals, 1);
    } else if (mode === 'sdk-cleanup-failure') {
      await seed();
      assert.equal(originals.length, 1);
      await local.gateway.closeSession({ sessionKey: 'sdk-session' });
      const first = await local.dispose().catch(error => error);
      const second = await local.dispose().catch(error => error);
      assert.ok(first instanceof Error); assert.equal(first, second);
      assert.equal(disposals, 1);
      assert.equal(local.registry.ownedSdkPlugins.has(originals[0]), true);
      const database = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-contribution-authority.sqlite'));
      try { assert.ok(database.prepare('SELECT COUNT(*) AS n FROM claims').get().n > 0); }
      finally { database.close(); }
    } else {
      const participant = resolvePluginDeletionParticipantDatabase();
      fs.mkdirSync(path.dirname(participant), { recursive: true });
      const database = new DatabaseSync(participant);
      database.exec('CREATE TABLE owner(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
      const identities = createRequire(import.meta.url)('../../ui/server/utils/processIdentity.cjs');
      database.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify({ token: 'original-web', state: 'active',
        identity: identities.getProcessIdentity(process.pid) })); database.close();
      const binding = { operationId: 'sdk-owner', pluginName: 'demo', pluginPath: target, managedRoot: path.dirname(target) };
      const stage = value => recordPluginDeletionParticipantStage(participant, 'original-web', binding, value);
      let releaseLoad, loadEntered;
      const entered = new Promise(done => { loadEntered = done; });
      const heldLoad = new Promise(done => { releaseLoad = done; });
      const readFile = fsp.readFile;
      if (mode === 'sdk-inflight') {
        fsp.readFile = async function(file, ...args) {
          if (String(file) === path.join(sdkPath, 'plugin.json')) { loadEntered(); await heldLoad; }
          return readFile.call(this, file, ...args);
        };
        syncBuiltinESMExports();
      }
      let preparation;
      try {
        preparation = seed().then(value => ({ value }), error => ({ error }));
        if (mode === 'sdk-inflight') await entered;
        else {
          const prepared = await preparation; assert.equal(prepared.error, undefined);
          assert.equal(originals.length, 1);
          assert.equal(local.registry.sdkSessionPlugins.get('sdk-session')[0], originals[0]);
          assert.match(originals[0].commands[0].content, /ORIGINAL_SDK_COMMAND/);
          assert.ok(runtime.sessionLeases > 0);
          await local.registry.setSdkSessionConfig('survivor', { plugins: [{ type: 'local', path: sdkPath }] }, project);
        }
        stage('prepared');
        let settled = false;
        const caller = { scope: {} };
        const begin = local.gateway.beginPluginDeletion({ version: 1, ...binding }, caller);
        void begin.then(() => { settled = true; });
        await new Promise(done => setTimeout(done, 40));
        assert.equal(settled, false); assert.equal(disposals, 0);
        if (mode === 'sdk-inflight') {
          releaseLoad();
          assert.match((await preparation).error?.message ?? '', /fenced/);
          assert.equal(local.registry.sdkSessionPlugins.has('sdk-session'), false);
        } else {
          await local.gateway.closeSession({ sessionKey: 'sdk-session' });
          local.registry.clearSdkSessionState('sdk-session');
        }
        const permit = await begin;
        assert.equal(permit.status, 'permitted'); assert.equal(disposals, mode === 'sdk-inflight' ? 1 : 2);
        stage('stopped'); stage('cancelled');
        let rebuildEntered, releaseRebuild;
        const rebuilding = new Promise(done => { rebuildEntered = done; });
        const rebuildGate = new Promise(done => { releaseRebuild = done; });
        if (mode === 'sdk-rebuild-clear') {
          fsp.readFile = async function(file, ...args) {
            if (String(file) === path.join(sdkPath, 'plugin.json')) { rebuildEntered(); await rebuildGate; }
            return readFile.call(this, file, ...args);
          };
          syncBuiltinESMExports();
        }
        const finishing = local.gateway.finishPluginDeletion({ version: 1, operationId: binding.operationId,
          permitId: permit.permitId, outcome: 'cancelled' }, caller);
        if (mode === 'sdk-rebuild-clear') {
          await rebuilding;
          local.registry.clearSdkSessionState('survivor');
          releaseRebuild();
        }
        const finish = await finishing;
        assert.equal(finish.status, 'released'); stage('released');
        if (mode !== 'sdk-inflight') {
          assert.equal(local.registry.sdkSessionPlugins.has('sdk-session'), false, 'Cleared session must not be resurrected');
          const fresh = local.registry.sdkSessionPlugins.get('survivor')?.[0];
          if (mode === 'sdk-rebuild-clear') assert.equal(fresh, undefined, 'Cleared during rebuild must not publish');
          else {
            assert.ok(fresh); assert.notEqual(fresh, originals[0]); assert.equal(fresh.name, 'sdk');
            assert.match(fresh.commands[0].content, /ORIGINAL_SDK_COMMAND/);
          }
        }
        await local.dispose();
      } finally { releaseLoad(); fsp.readFile = readFile; syncBuiltinESMExports(); }
    }
    assert.equal(model.requests.length, 0);
    process.send({ event: 'verified', mode, originals: originals.length, disposals, modelRequests: 0 });
    process.disconnect();
  }
} catch (error) {
  if (mode === 'authority' && (error?.code === 'result_unknown' || /ownership is unconfirmed|Another or unconfirmed/.test(String(error)))) {
    // A refused entry must still close resources acquired before its authority claim.
    await local?.dispose().catch(() => {});
    process.send({ event: 'refused', code: error.code, message: error.message });
  } else { console.error(error); process.exitCode = 1; await local?.dispose().catch(() => {}); }
  process.disconnect();
}
