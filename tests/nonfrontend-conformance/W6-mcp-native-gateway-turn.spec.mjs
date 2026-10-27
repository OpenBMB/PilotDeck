import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';

const worker = fileURLToPath(new URL('./W6-mcp-native-registry-worker.mjs', import.meta.url));
const activeToolReload = process.env.W6_MCP_ACTIVE_TOOL_RELOAD === '1';
const projectBinding = process.env.W6_MCP_PROJECT_BINDING === '1';
const alive = pid => {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
async function waitForFile(file) {
  const deadline = Date.now() + 8000;
  while (!existsSync(file)) {
    assert.ok(Date.now() < deadline, 'missing Gateway native observation: ' + file);
    await delay(10);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

test((projectBinding ? 'project-bound: ' : '') + (activeToolReload
  ? 'W6 built-in Gateway reload during native MCP execution preserves the active turn and defers replacement'
  : 'W6 built-in Gateway dirty reload retains committed MCP history and invokes only the replacement process'), async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'native-gateway-turn');
  mkdirSync(join(root, '.pilotdeck'), { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n');
  const configure = generation => writeFileSync(join(root, '.pilotdeck/mcp.json'), JSON.stringify({
    mcpServers: { fixture: { command: process.execPath,
      args: [worker, root, generation, ...(activeToolReload && generation === 'old' ? ['hold-tool'] : [])], perSession: true } },
  }));
  configure('old');
  const requests = [];
  const model = {
    async *stream(request) {
      yield { type: 'request_started', provider: 'test', model: 'test' };
      yield { type: 'message_start', role: 'assistant' };
      if (!request.tools?.length) {
        yield { type: 'text_delta', text: '{"title":"Native MCP reload"}' };
        yield { type: 'message_end', finishReason: 'stop' };
        return;
      }
      requests.push(structuredClone(request));
      const input = request.messages.filter(message => message.role === 'user')
        .flatMap(message => message.content).filter(block => block.type === 'text')
        .map(block => block.text).filter(text => text === 'native-first' || text === 'native-second').at(-1);
      assert.ok(input);
      const id = input + '-identity';
      const result = request.messages.flatMap(message => message.content)
        .find(block => block.type === 'tool_result' && block.toolCallId === id);
      if (!result) {
        assert.ok(request.tools.some(tool => tool.name === 'mcp__fixture__identity'));
        yield { type: 'tool_call_start', id, name: 'mcp__fixture__identity' };
        yield { type: 'tool_call_end', toolCall: { id, name: 'mcp__fixture__identity', input: {} } };
        yield { type: 'message_end', finishReason: 'tool_call' };
      } else {
        yield { type: 'text_delta', text: input + '-complete' };
        yield { type: 'message_end', finishReason: 'stop' };
      }
    },
    async complete() { return { role: 'assistant', content: [], finishReason: 'stop' }; },
    getCapabilities: () => ({ ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true }),
    getMultimodal: () => ({ input: ['text'] }), getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, builtinPlugins: [],
    permissionMode: 'bypassPermissions', __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: 'test', generate: async () => null }),
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1',
      ...(projectBinding ? { STAFFDECK_PROJECT_BINDING_ENABLED: 'true' } : {}) } });
  const sessionKey = 'native-gateway-mcp';
  const observedRuntimes = new Set();
  if (projectBinding) {
    const resolveRuntime = local.registry.resolve.bind(local.registry);
    local.registry.resolve = key => {
      const runtime = resolveRuntime(key);
      observedRuntimes.add(runtime);
      return runtime;
    };
  }
  const record = (generation, name) => join(root, generation + '-' + name);
  const collect = async (message, runId) => {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey, projectKey: root, channelKey: 'test', message, runId })) events.push(event);
    return events;
  };
  const readHistory = () => readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: sessionKey });
  let firstPending;
  let second;
  let activeObservation;
  let reloadActivation;
  try {
    await local.ready;
    const oldRuntime = local.registry.resolve(root);
    let replacementRuntime;
    firstPending = collect('native-first', 'native-first-run');
    if (activeToolReload) {
      const started = await waitForFile(record('old', 'tool-started.json'));
      configure('replacement');
      const reload = await local.gateway.reloadExtensions({ projectKey: root, changedPaths: ['.pilotdeck/mcp.json'] });
      reloadActivation = reload.activation;
      assert.equal(reload.activation.status, projectBinding ? 'published' : 'deferred');
      replacementRuntime = local.registry.resolve(root);
      if (projectBinding) assert.deepEqual(reload.activation.generations,
        [{ projectKey: root, generationId: replacementRuntime.generationId }]);
      assert.notEqual(replacementRuntime, oldRuntime);
      const rejected = await collect('competing-input', 'competing-run');
      assert.equal(rejected.filter(event => event.type === 'error' && event.code === 'session_busy').length, 1, JSON.stringify(rejected));
      assert.equal(requests.length, 1);
      assert.equal(oldRuntime.sessionLeases, 1);
      assert.equal(replacementRuntime.sessionLeases, 0);
      assert.equal(alive(started.pid), true);
      assert.equal(existsSync(record('old', 'eof.json')), false);
      assert.equal(existsSync(record('replacement', 'ready.json')), false);
      const during = await readHistory();
      assert.equal(during.entries.filter(entry => entry.type === 'accepted_input').length, 1);
      assert.equal(during.entries.filter(entry => ['tool_result', 'turn_result'].includes(entry.type)).length, 0);
      activeObservation = { oldPid: started.pid, modelRequests: requests.length,
        oldLeases: oldRuntime.sessionLeases, newLeases: replacementRuntime.sessionLeases,
        competingBusy: true, oldEof: false, replacementReady: false,
        acceptedInputs: 1, toolResults: 0, turnResults: 0 };
      writeFileSync(record('old', 'tool-release'), 'release');
    }
    const first = await firstPending;
    assert.equal(first.filter(event => event.type === 'turn_completed' && event.resultType === 'success').length, 1, JSON.stringify(first));
    assert.equal(first.filter(event => event.type === 'tool_call_finished' && event.ok).length, 1);
    const oldIdentity = await waitForFile(record('old', 'ready.json'));
    assert.equal(requests.length, 2);
    const before = await readHistory();
    const originalTool = before.entries.find(entry => entry.type === 'tool_result');
    assert.ok(originalTool.runtimeCommit?.receiptId);
    assert.ok(JSON.stringify(originalTool).includes(String(oldIdentity.pid)));
    if (!activeToolReload) {
      configure('replacement');
      const reload = await local.gateway.reloadExtensions({ projectKey: root, changedPaths: ['.pilotdeck/mcp.json'] });
      reloadActivation = reload.activation;
      replacementRuntime = local.registry.resolve(root);
      if (projectBinding) {
        assert.equal(reload.activation.status, 'published');
        assert.deepEqual(reload.activation.generations, [{ projectKey: root, generationId: replacementRuntime.generationId }]);
      }
    }
    let secondSettled = false;
    second = collect('native-second', 'native-second-run').finally(() => { secondSettled = true; });
    await waitForFile(record('old', 'eof.json'));
    assert.equal(secondSettled, false);
    assert.equal(requests.length, 2);
    assert.equal(oldRuntime.sessionLeases, 1);
    assert.equal(replacementRuntime.sessionLeases, 0);
    assert.equal(alive(oldIdentity.pid), true);
    assert.equal(existsSync(record('replacement', 'ready.json')), false);
    const held = { requests: requests.length, oldProjectLeases: oldRuntime.sessionLeases,
      newProjectLeases: replacementRuntime.sessionLeases, oldPidLive: true, replacementReady: false };
    writeFileSync(record('old', 'release'), 'release');
    const secondEvents = await second;
    assert.equal(secondEvents.filter(event => event.type === 'turn_completed' && event.resultType === 'success').length, 1, JSON.stringify(secondEvents));
    assert.equal(secondEvents.filter(event => event.type === 'tool_call_finished' && event.ok).length, 1);
    const replacementIdentity = await waitForFile(record('replacement', 'ready.json'));
    const currentRuntime = local.registry.resolve(root);
    const leased = [...observedRuntimes].filter(runtime => runtime.projectRoot === root && runtime.sessionLeases === 1);
    if (projectBinding) assert.equal(leased.length, 1, 'identify exact session lease independently of watcher invalidation');
    const publishedRuntime = projectBinding ? leased[0] : currentRuntime;
    assert.equal(publishedRuntime.sessionLeases, 1);
    assert.notEqual(replacementIdentity.pid, oldIdentity.pid);
    assert.equal(alive(oldIdentity.pid), false);
    assert.equal(requests.length, 4);
    const persisted = await readHistory();
    const selected = type => persisted.entries.filter(entry => entry.type === type);
    assert.equal(selected('accepted_input').length, 2);
    assert.equal(selected('turn_result').length, 2);
    const toolResults = selected('tool_result');
    assert.equal(toolResults.length, 2);
    assert.deepEqual(toolResults.find(entry => entry.result.toolCallId === 'native-first-identity'), originalTool);
    const newTool = toolResults.find(entry => entry.result.toolCallId === 'native-second-identity');
    assert.ok(newTool.runtimeCommit?.receiptId);
    assert.ok(JSON.stringify(newTool).includes(String(replacementIdentity.pid)));
    assert.notEqual(newTool.runtimeCommit.receiptId, originalTool.runtimeCommit.receiptId);
    for (const turnId of ['native-first-run', 'native-second-run']) {
      const entries = persisted.entries.filter(entry => entry.turnId === turnId);
      assert.equal(entries.filter(entry => entry.type === 'accepted_input').length, 1);
      assert.equal(entries.filter(entry => entry.type === 'tool_result').length, 1);
      assert.equal(entries.filter(entry => entry.type === 'turn_result').length, 1);
    }
    const runtimeStatesBeforeClose = { session: publishedRuntime.runtimeState, current: currentRuntime.runtimeState };
    const closing = local.gateway.closeSession({ sessionKey });
    await waitForFile(record('replacement', 'eof.json'));
    assert.equal(publishedRuntime.sessionLeases, 1);
    assert.equal(alive(replacementIdentity.pid), true);
    writeFileSync(record('replacement', 'release'), 'release');
    await closing;
    assert.equal(publishedRuntime.sessionLeases, 0);
    assert.equal(alive(replacementIdentity.pid), false);
    const evidence = { pids: [oldIdentity.pid, replacementIdentity.pid], activeObservation, held, modelRequests: requests.length,
      ...(projectBinding ? { projectBinding, reloadActivation,
        projectGenerations: { old: oldRuntime.generationId, activation: replacementRuntime.generationId,
          actualSession: publishedRuntime.generationId, registryCurrent: currentRuntime.generationId },
        runtimeStatesBeforeClose,
        registryCurrentIsSession: currentRuntime === publishedRuntime } : {}),
      counts: { accepted: selected('accepted_input').length, toolResults: toolResults.length, turnResults: selected('turn_result').length },
      originalToolUnchanged: true, toolResults, replacementIdentity,
      publishedRuntimeWasEarlyCandidate: publishedRuntime === replacementRuntime,
      final: { oldLeases: oldRuntime.sessionLeases, newLeases: publishedRuntime.sessionLeases,
        live: [oldIdentity.pid, replacementIdentity.pid].map(alive) },
      boundary: 'Actual built-in Gateway Router/default Session/AgentLoop/native MCP and durable transcript with controlled ModelRuntime. Two read-only identity tool executions;no real provider,external business mutation,OS crash,hostile process tree or cross-OS proof.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_NATIVE_GATEWAY_MCP ' + JSON.stringify(evidence));
  } finally {
    writeFileSync(record('old', 'tool-release'), 'release');
    for (const generation of ['old', 'replacement']) writeFileSync(record(generation, 'release'), 'release');
    await firstPending?.catch(() => undefined);
    await second?.catch(() => undefined);
    await local.dispose();
  }
});
