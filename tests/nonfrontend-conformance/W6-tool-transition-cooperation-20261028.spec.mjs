import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createAgentLoopSidecarRuntimeFactory } from '../../src/agent/modules/transport/agentLoopSidecarClient.js';
import { createSidecarModuleComposition } from '../../src/agent/modules/transport/sidecarHostModulePorts.js';
import { createStdioAgentLoopSidecarConnectionFactory } from '../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.js';
import { createTcpAgentLoopSidecarConnectionFactory } from '../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { runToolTransitionPeer } from './fixtures/W6-tool-transition-peer.mjs';

const root = dirname(fileURLToPath(import.meta.url));

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

function config() {
  return { agentLoop: { preset: 'legacy' }, provider: 'test-provider', model: 'test-model', cwd: process.cwd(),
    permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) };
}

function result(toolCallId = 'tt02-tool-call') {
  return { type: 'success', toolCallId, toolName: 'tt02-tool', content: [{ type: 'text', text: 'effect once' }],
    startedAt: '2026-10-28T00:00:00.000Z', completedAt: '2026-10-28T00:00:00.001Z' };
}

async function runProfile(profile) {
  const effectEntered = gate();
  const observerEntered = gate();
  const observerRelease = gate();
  const commitEntered = gate();
  const commitRelease = gate();
  const deliveryEntered = gate();
  const deliveryRelease = gate();
  const counts = { effect: 0, observer: 0, commit: 0, durable: 0 };
  const observations = [];
  let server;
  let connection;
  if (profile === 'stdio') {
    connection = createStdioAgentLoopSidecarConnectionFactory({ command: process.execPath,
      args: [join(root, 'fixtures/W6-tool-transition-peer.mjs'), '--stdio'], cwd: process.cwd(), env: { ...process.env, NODE_OPTIONS: '' } });
  } else {
    server = createServer(socket => { runToolTransitionPeer(socket, socket); });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    connection = createTcpAgentLoopSidecarConnectionFactory({ host: '127.0.0.1', port: address.port });
  }
  try {
    const modules = createSidecarModuleComposition({
      model: { async prepare({ request }) { return { request, provider: request.provider, model: request.model }; }, async *stream() {} },
      toolExecution: {
        list: () => [{ name: 'tt02-tool', description: 'TT02 effect', kind: 'custom', inputSchema: { type: 'object' },
          isReadOnly: () => false, isConcurrencySafe: () => false, execute: async () => result() }],
        async executeAll(calls) {
          counts.effect++;
          assert.equal(calls.length, 1);
          effectEntered.release();
          return [result(calls[0].id)];
        },
      },
    });
    const factory = createAgentLoopSidecarRuntimeFactory({
      connect: input => connection(input),
      transportObserver: { observe(observation) { observations.push(observation); } },
      capabilityResultObserver: { async onCapabilityResults(results) {
        counts.observer++;
        assert.equal(results.length, 1);
        observerEntered.release();
        await observerRelease.promise;
      } },
    });
    const runner = factory({ config: config(), sidecarModules: modules });
    const input = { turn: { sessionId: `tt02-${profile}-session`, turnId: `tt02-${profile}-turn`, messages: [] },
      execution: { identity: { runId: `tt02-${profile}-run`, operationId: `tt02-${profile}-operation` } },
      host: { persistence: {
        async commitMessage(message, operationId) {
          counts.commit++;
          assert.equal(operationId, 'tt02-commit');
          assert.equal(message.content[0].text, 'history committed once');
          commitEntered.release();
          await commitRelease.promise;
          return { receiptId: 'tt02-receipt', operationId, owner: 'test', confirmation: 'confirmation-only', entries: [] };
        },
        async onDurableMessage(message) {
          counts.durable++;
          assert.equal(message.content[0].text, 'history committed once');
          deliveryEntered.release();
          await deliveryRelease.promise;
        },
      } },
    };
    const events = [];
    const running = (async () => { for await (const event of runner.run(input)) events.push(event); })();
    await effectEntered.promise;
    await observerEntered.promise;
    assert.equal(events.some(event => event.type === 'turn_completed'), false);
    observerRelease.release();
    await commitEntered.promise;
    assert.equal(events.some(event => event.type === 'turn_completed'), false);
    commitRelease.release();
    await deliveryEntered.promise;
    assert.equal(events.some(event => event.type === 'turn_completed'), false);
    deliveryRelease.release();
    await running;
    assert.equal(counts.effect, 1);
    assert.equal(counts.observer, 1);
    assert.equal(counts.commit, 1);
    assert.equal(counts.durable, 1);
    assert.ok(observations.some(observation => observation.type === 'pending_module_call_replayed'));
    assert.ok(observations.some(observation => observation.type === 'cached_module_response_replayed'));
    assert.equal(events.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(events.at(-1)?.result?.type, 'success');
    return { profile, counts, terminalAfter: ['observer', 'commit', 'delivery'], observations: observations.map(observation => observation.type) };
  } finally {
    await server?.close();
  }
}

for (const profile of ['stdio', 'tcp']) {
  test(`W6 TT02 ${profile} replays immutable capability calls once and drains history/commit/delivery before terminal`, async () => {
    const report = await runProfile(profile);
    console.log(`W6_TT02_PROFILE ${JSON.stringify(report)}`);
  });
}
