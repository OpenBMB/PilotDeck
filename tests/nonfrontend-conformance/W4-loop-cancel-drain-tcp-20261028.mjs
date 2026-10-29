import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {AgentLoop} from '../../src/agent/loop/AgentLoop.js';
import {createSidecarAgentTurnCapabilities} from '../../src/agent/runtime/createSidecarAgentTurnCapabilities.js';
import {createDefaultPermissionContext} from '../../src/permission/index.js';
import {AgentLoopSidecarServer} from '../../src/agent/modules/transport/agentLoopSidecarServer.js';
import {AgentLoopSidecarTcpServer} from '../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js';
import {createTcpAgentLoopSidecarConnectionFactory} from '../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js';
import {createAgentLoopSidecarRuntimeFactory} from '../../src/agent/modules/transport/agentLoopSidecarClient.js';
import {createSidecarModuleComposition} from '../../src/agent/modules/transport/sidecarHostModulePorts.js';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise, release};
}

test('W4 selected TCP cancellation ACK preserves accepted identity and waits original plugin disposal before terminal', async () => {
  const entered = gate(), hook = gate(), disposing = gate(), disposal = gate(), cancelAck = gate();
  const incoming = [], outgoing = [], trace = [], accepted = [];
  const counts = {create: 0, hook: 0, dispose: 0, model: 0, close: 0};
  const controller = new AbortController();
  let settled = false, sequence = 0;
  const config = {provider: 'fixture', model: 'fixture', cwd: process.env.TMPDIR,
    permissionMode: 'default', permissionContext: createDefaultPermissionContext({cwd: process.env.TMPDIR, canPrompt: false}),
    agentLoop: {preset: 'minimal'}};
  const sidecar = new AgentLoopSidecarServer(({request, abortSignal}) => {
    accepted.push({runId: request.runId, operationId: request.operationId, requestId: request.requestId,
      sessionId: request.sessionId, turnId: request.turnId});
    const loopConfig = {...config, agentLoop: {preset: 'minimal', plugins: [{id: 'w4.cancel-drain'}]}};
    const loop = new AgentLoop(loopConfig, createSidecarAgentTurnCapabilities(loopConfig, {
      ports: {model: {
        async prepare({request}) { counts.model++; return {request, provider: 'fixture', model: 'fixture'}; },
        async *stream() { assert.fail('Cancelled hook must not reach model stream'); },
      }, toolExecution: {list: () => [], executeAll: async () => { assert.fail('No tool execution'); }}},
      context: {prepareForModel: async input => ({messages: input.messages, tools: input.tools,
        systemPromptParts: [], diagnostics: [], boundaries: []})},
    }), [{id: 'w4.cancel-drain', apiVersion: 2, create() {
      counts.create++;
      return {hooks: {async beforeRequest(view) {
        counts.hook++; assert.equal(view.runId, request.runId); trace.push('hook.enter'); entered.release();
        await hook.promise; trace.push('hook.late-return'); return {};
      }}, async dispose() {
        counts.dispose++; trace.push('dispose.enter'); disposing.release();
        await disposal.promise; trace.push('dispose.confirmed');
      }};
    }}]);
    return {loop, input: {turn: {sessionId: request.sessionId, turnId: request.turnId, messages: []},
      execution: {abortSignal, identity: {runId: request.runId, operationId: request.operationId}}}};
  }, {capabilities: {capabilitiesVersion: '2.0', agentLoopPlugins: 2, methods: [
    {name: 'execute', enabled: true, profiles: ['streaming'], cancel: true, resumeSupport: 'none'},
    {name: 'cancel', enabled: true},
  ]}});
  const server = new AgentLoopSidecarTcpServer(sidecar);
  const address = await server.listen({port: 0});
  const connect = createTcpAgentLoopSidecarConnectionFactory(address);
  const factory = createAgentLoopSidecarRuntimeFactory({uuid: () => String(++sequence), connect: async input => {
    const original = await connect(input);
    return {
      async send(message) { outgoing.push(structuredClone(message)); await original.send(message); },
      async *receive() {
        for await (const message of original.receive()) {
          incoming.push(structuredClone(message));
          const cancel = outgoing.find(item => item.method === 'cancel' && item.messageId === message.inReplyTo);
          if (cancel) { trace.push('cancel.ack'); cancelAck.release(); }
          if (message.final) trace.push('terminal.received');
          yield message;
        }
      },
      async close(reason) { counts.close++; trace.push('transport.close'); await original.close(reason); },
    };
  }});
  const sidecarModules = createSidecarModuleComposition({
    model: {async prepare() { assert.fail('No host model'); }, async *stream() { assert.fail('No host model'); }},
    toolExecution: {list: () => [], executeAll: async () => { assert.fail('No host tool'); }},
  });
  const runner = factory({config, sidecarModules});
  async function collect(turnId, abortSignal) {
    const events = [];
    const iterator = runner.run({turn: {sessionId: 'session', turnId, messages: []}, execution: {abortSignal}});
    while (true) { const next = await iterator.next(); if (next.done) return {events, result: next.value}; events.push(next.value); }
  }
  const running = collect('original-turn', controller.signal);
  void running.then(() => { settled = true; }, () => { settled = true; });
  const save = (name, value) => fs.writeFileSync(path.join(process.env.TMPDIR, name), JSON.stringify(value, null, 2));
  try {
    await Promise.race([entered.promise, running.then(value => { throw new Error(`Turn ended before hook: ${JSON.stringify(value)}`); })]);
    controller.abort('W4_original_host_cancel');
    await cancelAck.promise; await disposing.promise;
    const cancel = outgoing.find(item => item.method === 'cancel');
    const ack = incoming.find(item => item.inReplyTo === cancel.messageId);
    const held = {settled, finals: incoming.filter(item => item.final).length, counts: {...counts},
      accepted, cancel, ack, trace: [...trace], outgoing, incoming};
    save('held.json', held);
    assert.equal(ack.ok, true); assert.equal(ack.payload.cancelled, true);
    for (const key of ['runId', 'operationId', 'requestId']) assert.equal(cancel[key], accepted[0][key]);
    assert.equal(ack.payload.operationId, accepted[0].operationId);
    assert.equal(settled, false); assert.equal(held.finals, 0); assert.equal(counts.close, 0);
    await assert.rejects(collect('late-turn'), /does not support concurrent turns/);
    assert.equal(accepted.length, 1); assert.equal(counts.create, 1);
    disposal.release();
    const completed = await running;
    const finals = incoming.filter(item => item.final);
    save('completed.json', {completed, finals, accepted, counts, trace, outgoing, incoming});
    assert.equal(finals.length, 1); assert.equal(finals[0].outcome, 'cancelled');
    for (const key of ['runId', 'operationId', 'requestId']) assert.equal(finals[0][key], accepted[0][key]);
    assert.equal(completed.result.result.type, 'aborted');
    assert.ok(trace.indexOf('dispose.confirmed') < trace.indexOf('terminal.received'));
    assert.ok(trace.indexOf('terminal.received') < trace.indexOf('transport.close'));
    assert.deepEqual(counts, {create: 1, hook: 1, dispose: 1, model: 0, close: 1});
  } finally {
    hook.release(); disposal.release(); await Promise.allSettled([running]); await server.close();
    save('fixture-cleanup.json', {counts, trace});
  }
});
