import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

const worker = fileURLToPath(new URL('./W6-mcp-native-registry-worker.mjs', import.meta.url));
const alive = pid => {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
async function waitForFile(file) {
  const deadline = Date.now() + 5000;
  while (!existsSync(file)) {
    assert.ok(Date.now() < deadline, 'missing Handle reload observation: ' + file);
    await delay(10);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

test('W6 Gateway extension reload defers activation while original project scope retains native MCP', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'extension-reload-scope');
  mkdirSync(join(root, '.pilotdeck'), { recursive: true });
  const pilotHome = join(root, 'pilot-home');
  mkdirSync(pilotHome);
  writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
  writeFileSync(join(pilotHome, 'pilotdeck.yaml'), readFileSync(join(root, 'pilotdeck.yaml')));
  const configure = generation => writeFileSync(join(root, '.pilotdeck/mcp.json'), JSON.stringify({
    mcpServers: { fixture: { command: process.execPath, args: [worker, root, generation], perSession: true } },
  }));
  configure('old');
  const toolRegistries = [];
  let modelCalls = 0;
  const model = {
    async *stream() { modelCalls++; assert.fail('reload must not execute model'); },
    async complete() { modelCalls++; assert.fail('reload must not execute model'); },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome, builtinPlugins: [],
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' }, __testModelFactory: () => model,
    __testAgentLoopFactory: input => {
      toolRegistries.push(input.dependencies.tools.registry);
      return { snapshotFileState: () => ({}), async *run() { assert.fail('no turn'); } };
    } });
  const record = (generation, name) => join(root, generation + '-' + name);
  const context = { sessionKey: 'native-handle-reload', projectKey: root, channelKey: 'test' };
  const handles = [];
  let reloading;
  try {
    await local.ready;
    const oldRuntime = local.registry.resolve(root);
    const old = await local.registry.createSession(context);
    handles.push(old);
    const oldIdentity = await waitForFile(record('old', 'ready.json'));
    assert.equal(old.state, 'active');
    assert.equal(oldRuntime.sessionLeases, 1);
    assert.equal(toolRegistries.length, 1);
    configure('replacement');
    const activation = await local.gateway.reloadExtensions({ projectKey: root, changedPaths: ['.pilotdeck/mcp.json'] });
    assert.deepEqual(activation, { reloaded: true, changedPaths: ['.pilotdeck/mcp.json'],
      activation: { status: 'deferred', restartRequired: false, deferredUntil: 'next-runtime' } });
    assert.equal(activation.activation.generations, undefined);
    assert.equal(oldRuntime.runtimeState, 'retired');
    assert.equal(oldRuntime.sessionLeases, 1);
    assert.equal(old.state, 'active');
    assert.equal(alive(oldIdentity.pid), true);
    const replacementRuntime = local.registry.resolve(root);
    assert.notEqual(replacementRuntime, oldRuntime);
    assert.notEqual(replacementRuntime.generationId, oldRuntime.generationId);
    assert.equal(oldRuntime.runtimeState, 'retired');
    let reloadSettled = false;
    reloading = local.registry.recreateSession(context, old.session, () => old.dispose('native_reload'));
    void reloading.then(() => { reloadSettled = true; }, () => { reloadSettled = true; });
    assert.deepEqual(await waitForFile(record('old', 'eof.json')), oldIdentity);
    assert.equal(reloadSettled, false);
    assert.equal(old.state, 'draining');
    assert.equal(alive(oldIdentity.pid), true);
    assert.equal(oldRuntime.sessionLeases, 1);
    assert.equal(replacementRuntime.sessionLeases, 0);
    assert.equal(toolRegistries.length, 1);
    assert.equal(existsSync(record('replacement', 'ready.json')), false);
    const held = { oldState: old.state, oldProjectLeases: oldRuntime.sessionLeases,
      replacementProjectLeases: replacementRuntime.sessionLeases, loopAssemblies: toolRegistries.length,
      oldPidLive: alive(oldIdentity.pid), replacementReady: false };
    writeFileSync(record('old', 'release'), 'release');
    const replacement = await reloading;
    handles.push(replacement);
    const replacementIdentity = await waitForFile(record('replacement', 'ready.json'));
    assert.notEqual(replacement, old);
    assert.notEqual(replacementIdentity.pid, oldIdentity.pid);
    assert.equal(old.state, 'disposed');
    assert.equal(alive(oldIdentity.pid), false);
    assert.equal(oldRuntime.sessionLeases, 0);
    assert.equal(oldRuntime.runtimeState, 'disposed');
    assert.equal(replacement.state, 'active');
    assert.equal(replacementRuntime.sessionLeases, 1);
    assert.equal(toolRegistries.length, 2);
    const tool = toolRegistries[1].get('mcp__fixture__identity');
    assert.ok(tool);
    const output = await tool.execute({}, { abortSignal: new AbortController().signal });
    assert.deepEqual(JSON.parse(output.content[0].text), replacementIdentity);
    const closing = replacement.dispose('test_finished');
    assert.deepEqual(await waitForFile(record('replacement', 'eof.json')), replacementIdentity);
    assert.equal(replacement.state, 'draining');
    assert.equal(replacementRuntime.sessionLeases, 1);
    assert.equal(alive(replacementIdentity.pid), true);
    writeFileSync(record('replacement', 'release'), 'release');
    await closing;
    assert.equal(replacement.state, 'disposed');
    assert.equal(replacementRuntime.sessionLeases, 0);
    assert.equal(alive(replacementIdentity.pid), false);
    assert.equal(modelCalls, 0);
    const evidence = { activation, projectGenerations: { old: oldRuntime.generationId, replacement: replacementRuntime.generationId }, pids: [oldIdentity.pid, replacementIdentity.pid], held,
      afterReload: { oldState: old.state, oldProjectLeases: oldRuntime.sessionLeases,
        oldRuntimeState: oldRuntime.runtimeState, replacementIdentity, loopAssemblies: toolRegistries.length },
      final: { replacementState: replacement.state, replacementProjectLeases: replacementRuntime.sessionLeases,
        pidsLive: [oldIdentity.pid, replacementIdentity.pid].map(alive), modelCalls },
      boundary: 'Actual createLocalGateway/ProjectRuntimeRegistry/ProjectSessionFactory/AgentHandle, native storage, project leases and default stdio MCP. Actual Gateway reloadExtensions callback invalidates project and marks selected sessions dirty; deferred result does not identify a published generation. Direct registry recreate API with exact old disposer; controlled non-executing loop/model and cooperative child EOF. No SessionRouter-driven recreation, active turn, provider execution, transcript commit, hostile process tree or cross-OS proof.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_EXTENSION_RELOAD_SCOPE ' + JSON.stringify(evidence));
  } finally {
    for (const generation of ['old', 'replacement']) writeFileSync(record(generation, 'release'), 'release');
    const result = await reloading?.catch(() => undefined);
    if (result && !handles.includes(result)) handles.push(result);
    await Promise.allSettled(handles.map(handle => handle.dispose('test_cleanup')));
    await local.dispose();
  }
});
