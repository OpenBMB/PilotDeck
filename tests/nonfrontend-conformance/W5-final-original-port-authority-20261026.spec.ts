import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { McpRuntime } from '../../src/mcp/runtime/McpRuntime.js';
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { getPilotProjectChatDir } from '../../src/pilot/index.js';
import type { PilotDeckToolDefinition } from '../../src/tool/index.js';

for (const perSession of [true, false]) test(`W5 final original ${perSession ? 'session' : 'shared'} MCP Port owns execution; graph reads cause no effects`, async () => {
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'authority-')), marker = join(root, 'mcp.pid');
  await writeFile(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { none: {} } } } } }));
  let runtime: McpRuntime | undefined, storage: AgentProjectSessionStorage | undefined;
  let starts = 0, stops = 0, runtimeCalls = 0, clientCalls = 0, appends = 0;
  const input = {}, signal = new AbortController().signal;
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
    builtinPlugins: [{ name: 'authority', path: root, source: 'builtin', manifest: { name: 'authority' },
      mcpServers: { authority: { command: process.execPath, perSession,
        args: ['--import', 'tsx', resolve('tests/fixtures/D-feature-mcp-server.ts'), marker], cwd: process.cwd() } } }],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' },
    mcpRuntimeFactory: specs => {
      const selected = runtime = new McpRuntime(specs), start = selected.start, stop = selected.stop, call = selected.callTool;
      selected.start = function (...args) { assert.equal(this, selected); starts++; return Reflect.apply(start, this, args); };
      selected.stop = function (...args) { assert.equal(this, selected); stops++; return Reflect.apply(stop, this, args); };
      selected.callTool = function (...args) {
        assert.equal(this, selected); assert.equal(args[2], input); assert.equal(args[3]?.signal, signal);
        runtimeCalls++; return Reflect.apply(call, this, args);
      };
      return selected;
    }, nativeSessionStorage: {
      getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
      createSessionStorage(value) {
        storage = createAgentProjectSessionStorage(value);
        const writer = storage.transcript, record = writer.recordSessionEvent;
        writer.recordSessionEvent = function (...args) { assert.equal(this, writer); appends++; return Reflect.apply(record, this, args); };
        return storage;
      },
    } });
  let handle: Awaited<ReturnType<typeof local.registry.createSession>> | undefined;
  try {
    await local.ready;
    handle = await local.registry.createSession({ sessionKey: 'authority', projectKey: root, channelKey: 'test' });
    assert.ok(runtime); assert.ok(storage);
    const producer = runtime.getModuleAssemblySnapshot(), graph = local.getModuleAssemblySnapshot();
    const client = producer.bindings.find(binding => binding.record.moduleId === 'mcp-client')!.value as {
      callTool: McpRuntime['callTool'];
    };
    const originalCall = client.callTool;
    client.callTool = function (...args) { assert.equal(this, client); clientCalls++; return Reflect.apply(originalCall, this, args); };
    const definition = producer.bindings.find(binding => binding.record.moduleId === 'mcp-tool-definition')!.value as PilotDeckToolDefinition;
    const rootRecord = graph.bindings.find(binding => binding.value === local.gateway)!.record;
    const reached = new Set<object>();
    const visit = (record: typeof rootRecord) => {
      if (reached.has(record)) return; reached.add(record);
      for (const edge of record.requires) { const next = graph.records.find(item => item.instanceId === edge.providerId); assert.ok(next); visit(next); }
      for (const edge of graph.ownership ?? []) if (edge.owner === record) visit(edge.member);
    }; visit(rootRecord);
    assert.deepEqual(graph.records.filter(record => !reached.has(record)).map(record => record.moduleId), []);
    for (const binding of producer.bindings) {
      assert.equal(graph.bindings.filter(item => item.value === binding.value && item.record === binding.record).length, 1);
      assert.equal(graph.ownership!.filter(edge => edge.member === binding.record).length, 1);
    }
    const baseline = { starts, stops, appends, runtimeCalls, clientCalls };
    for (let i = 0; i < 3; i++) {
      const current = local.getModuleAssemblySnapshot();
      for (const binding of producer.bindings) assert.ok(current.bindings.some(item => item.value === binding.value && item.record === binding.record));
    }
    assert.deepEqual({ starts, stops, appends, runtimeCalls, clientCalls }, baseline);
    const result = await definition.execute(input, { abortSignal: signal } as Parameters<PilotDeckToolDefinition['execute']>[1]);
    assert.equal(runtimeCalls, 1); assert.equal(clientCalls, 1);
    assert.ok(JSON.stringify(result).includes((await readFile(marker, 'utf8')).trim()));
    const after = { starts, stops, appends, runtimeCalls, clientCalls };
    local.getModuleAssemblySnapshot(); local.getModuleAssemblySnapshot();
    assert.deepEqual({ starts, stops, appends, runtimeCalls, clientCalls }, after);
    await writeFile(join(root, 'observations.json'), JSON.stringify({ perSession, baseline, after,
      reachedRecords: reached.size, totalRecords: graph.records.length, originalReceiverInputSignal: true,
      executableDefinitionCallsOriginalRuntimeAndNativeClientOnce: true, graphReadsHaveNoBusinessEffects: true,
      nativeReceipt: result, discoveryDescriptor: 'metadata only; no executable authority claimed' }, null, 2));
  } finally { await handle?.dispose('authority_done'); await local.dispose(); }
});
