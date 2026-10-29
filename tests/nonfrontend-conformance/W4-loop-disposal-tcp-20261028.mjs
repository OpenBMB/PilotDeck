import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentLoop } from '../../src/agent/loop/AgentLoop.js';
import { createSidecarAgentTurnCapabilities } from '../../src/agent/runtime/createSidecarAgentTurnCapabilities.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { AgentLoopSidecarServer } from '../../src/agent/modules/transport/agentLoopSidecarServer.js';
import { AgentLoopSidecarTcpServer } from '../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js';
import { createTcpAgentLoopSidecarConnectionFactory } from '../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js';
import { createAgentLoopSidecarRuntimeFactory } from '../../src/agent/modules/transport/agentLoopSidecarClient.js';
import { isAgentLoopResultUnknownError } from '../../src/agent/modules/transport/operationLedger.js';
import { validateModuleMessage } from '../../src/agent/modules/protocol.js';
import { createSidecarModuleComposition } from '../../src/agent/modules/transport/sidecarHostModulePorts.js';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

const tick = () => new Promise(resolve => setImmediate(resolve));
async function collect(runner, turnId) {
  const events = [];
  for await (const event of runner.run({ turn: { sessionId: 'session', turnId,
    messages: [{ role: 'user', content: [{ type: 'text', text: turnId }] }] } })) events.push(event);
  return events;
}

for (const refusal of [false, true]) {
  test(`W4 actual LoopPlugin TCP resume retains old scope; disposer ${refusal ? 'refusal remains unknown' : 'drains before wire final'}`, async t => {
    const committed = gate(), reply = gate(), finishing = gate(), finish = gate(), disposing = gate(), dispose = gate();
    const loops = [];
    const trace = [], accepted = [], calls = [], responses = [], finals = [], outgoing = [], incoming = [];
    const counts = { old: { create: 0, hook: 0, observe: 0, finish: 0, dispose: 0 },
      next: { create: 0, hook: 0, observe: 0, finish: 0, dispose: 0 } };
    let selected = 'old', effects = 0, reconnects = 0, closes = 0, sequence = 0, drop = true, settled = false;
    let effectMessageId;
    const config = { provider: 'fixture', model: 'fixture', cwd: process.env.TMPDIR,
      permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: process.env.TMPDIR, canPrompt: false }),
      agentLoop: { preset: 'minimal' } };
    const capabilities = { capabilitiesVersion: '2.0', agentLoopPlugins: 2, methods: [
      { name: 'execute', enabled: true, profiles: ['streaming'], resumeSupport: 'streaming' },
      { name: 'resume', enabled: true }, { name: 'ack', enabled: true }, { name: 'status', enabled: true },
    ] };
    const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(({ request, abortSignal, callModule }) => {
      const generation = selected, count = counts[generation];
      accepted.push({ generation, runId: request.runId, operationId: request.operationId,
        requestId: request.requestId, sessionId: request.sessionId, turnId: request.turnId });
      const plugin = { id: 'w4.lifecycle', apiVersion: 2, create() {
        count.create++; trace.push(`${generation}:create`);
        return {
          hooks: { async beforeRequest(view) {
            count.hook++; assert.equal(view.sessionId, request.sessionId); assert.equal(view.turnId, request.turnId);
            assert.equal(view.runId, request.runId);
            const response = await callModule({ module: 'capability', runId: request.runId, operationId: request.operationId,
              requestId: `plugin-${generation}`, payload: { operation: 'w4_lifecycle', generation, turnId: view.turnId } });
            assert.equal(response.ok, true); trace.push(`${generation}:hook-return`); return {};
          } },
          observe(event) { assert.equal(event.sessionId, request.sessionId); assert.equal(event.turnId, request.turnId); count.observe++; },
          async finish(result) {
            count.finish++; assert.equal(result.turnId, request.turnId); trace.push(`${generation}:finish-enter`);
            if (generation === 'old') { finishing.release(); await finish.promise; }
            trace.push(`${generation}:finish-done`);
          },
          snapshot() { return { version: 1, value: { generation, turnId: request.turnId } }; },
          async dispose() {
            count.dispose++; trace.push(`${generation}:dispose-enter`);
            if (generation === 'old') { disposing.release(); await dispose.promise; }
            if (generation === 'old' && refusal) { trace.push('old:dispose-refused'); throw new Error('W4_PLUGIN_DISPOSE_REFUSED'); }
            trace.push(`${generation}:dispose-done`);
          },
        };
      } };
      const loopConfig = { ...config, agentLoop: { preset: 'minimal', plugins: [{ id: plugin.id }] } };
      const loop = new AgentLoop(loopConfig, createSidecarAgentTurnCapabilities(loopConfig, {
        ports: { model: {
          async prepare({ request: modelRequest }) { return { request: modelRequest, provider: 'fixture', model: 'fixture' }; },
          async *stream() { yield { type: 'text_delta', text: generation }; yield { type: 'message_end', finishReason: 'stop' }; },
        }, toolExecution: { list: () => [], executeAll: async () => [] } },
        context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
          systemPromptParts: [], diagnostics: [], boundaries: [] }) },
      }), [plugin]);
      loops.push(loop);
      return { loop, input: { turn: { sessionId: request.sessionId, turnId: request.turnId, messages: [] },
        execution: { abortSignal, identity: { runId: request.runId, operationId: request.operationId } } } };
    }, { capabilities }));
    const address = await server.listen({ port: 0 });
    const connect = createTcpAgentLoopSidecarConnectionFactory(address);
    const factory = createAgentLoopSidecarRuntimeFactory({ uuid: () => String(++sequence),
      moduleHandlers: { capability: () => async call => {
        assert.equal(call.payload.operation, 'w4_lifecycle'); effects++; trace.push(`${call.payload.generation}:effect`);
        return { ok: true, payload: { committed: effects } };
      } },
      connect: async input => {
        let active = await connect(input);
        const wrapped = {
          async send(message) {
            outgoing.push(structuredClone(message));
            if (message.kind === 'response' && message.inReplyTo === effectMessageId) {
              responses.push(structuredClone(message));
              if (drop) { drop = false; committed.release(); await reply.promise;
                await active.close('w4_drop_committed_plugin_reply'); throw new Error('W4 controlled TCP reply loss'); }
            }
            await active.send(message);
          },
          async *receive() {
            for await (const message of active.receive()) {
              assert.equal(validateModuleMessage(message).ok, true); incoming.push(structuredClone(message));
              if (message.kind === 'request' && message.method === 'module_call') {
                calls.push(structuredClone(message)); effectMessageId = message.messageId;
              }
              if (message.final) finals.push(structuredClone(message));
              yield message;
            }
          },
          async reconnect(input) { reconnects++; active = await active.reconnect(input); return wrapped; },
          async close(reason) { closes++; await active.close(reason); },
        };
        return wrapped;
      },
    });
    const sidecarModules = createSidecarModuleComposition({
      model: { async prepare() { assert.fail('No host model call'); }, async *stream() { assert.fail('No host model call'); } },
      toolExecution: { list: () => [], executeAll: async () => { assert.fail('No host tool call'); } },
    });
    const runner = factory({ config, sidecarModules });
    const running = collect(runner, 'old-turn');
    const outcome = running.then(events => ({ events }), error => ({ error }));
    void running.then(() => { settled = true; }, () => { settled = true; });
    try {
      await Promise.race([committed.promise, running.then(value => {
        assert.fail(`Turn ended before plugin effect: ${JSON.stringify({ value, accepted, trace })}`);
      })]);
      selected = 'next';
      assert.equal(effects, 1); assert.equal(counts.old.hook, 1); assert.equal(counts.next.create, 0);
      reply.release(); await finishing.promise;
      assert.equal(reconnects, 1); assert.equal(effects, 1); assert.equal(settled, false);
      assert.deepEqual(calls[1], calls[0]); assert.deepEqual(responses[1], responses[0]);
      assert.equal(calls[0].runId, accepted[0].runId); assert.equal(calls[0].operationId, accepted[0].operationId);
      assert.equal(calls[0].payload.turnId, accepted[0].turnId);
      await assert.rejects(collect(runner, 'rejected-during-finish'), /does not support concurrent turns/);
      assert.equal(accepted.length, 1); assert.equal(finals.length, 0);
      finish.release(); await disposing.promise; await tick();
      assert.equal(settled, false); assert.equal(finals.length, 0);
      await assert.rejects(collect(runner, 'rejected-during-dispose'), /does not support concurrent turns/);
      assert.equal(accepted.length, 1); assert.equal(counts.next.create, 0);
      dispose.release();
      const result = await outcome;
      if (refusal) {
        assert.ok(isAgentLoopResultUnknownError(result.error));
        assert.equal(finals[0].outcome, 'result_unknown');
        assert.equal(finals[0].payload?.pluginStateCandidate, undefined);
        assert.deepEqual(loops[0].snapshotPluginState(), {});
        const completion = incoming.filter(x => x.eventType === 'agent.turn_completed');
        assert.ok(completion.some(x => x.payload.result.type === 'success'));
      } else {
        assert.equal(result.error, undefined);
        assert.equal(result.events.filter(event => event.type === 'turn_completed').length, 1);
        assert.equal(finals[0].outcome, 'completed');
        assert.equal(finals[0].payload.result.type, 'success');
        assert.equal(finals[0].payload.pluginStateCandidate['w4.lifecycle'].value.generation, 'old');
      }
      assert.equal(finals[0].runId, accepted[0].runId);
      assert.equal(finals[0].operationId, accepted[0].operationId);
      assert.equal(finals[0].requestId, accepted[0].requestId);
      assert.ok(trace.includes('old:finish-done'));
      assert.equal(trace.includes('old:dispose-refused'), refusal);
      assert.equal(trace.includes('old:dispose-done'), !refusal);
      assert.equal(counts.old.create, 1); assert.equal(counts.old.finish, 1); assert.equal(counts.old.dispose, 1);
      assert.ok(counts.old.observe > 0); assert.equal(closes, 1);
      const next = factory({ config, sidecarModules });
      await collect(next, 'next-turn');
      assert.deepEqual(accepted.map(x => x.generation), ['old', 'next']);
      assert.notEqual(accepted[0].operationId, accepted[1].operationId);
      assert.equal(counts.next.create, 1); assert.equal(counts.next.hook, 1);
      assert.equal(counts.next.finish, 1); assert.equal(counts.next.dispose, 1);
      assert.equal(effects, 2); assert.equal(closes, 2);
      for (const method of ['hello', 'capabilities', 'resume', 'ack']) assert.ok(outgoing.some(x => x.method === method), method);
      const capsRequest = outgoing.find(x => x.method === 'capabilities');
      assert.equal(incoming.find(x => x.inReplyTo === capsRequest.messageId).payload.agentLoopPlugins, 2);
      assert.equal(incoming.find(x => x.inReplyTo === capsRequest.messageId).capabilitiesVersion, '2.0');
      t.diagnostic(JSON.stringify({ accepted, counts, effects, reconnects, closes, trace,
        oldModuleCallCopies: calls.filter(x => x.operationId === accepted[0].operationId).length,
        immutableReplay: true, terminal: finals[0].outcome, cleanupRefused: refusal,
        scope: 'Actual AgentLoop/LoopPlugin and native loopback TCP; controlled factory/plugin selection, local model and host effect; no installed loader or process restart' }));
    } finally {
      reply.release(); finish.release(); dispose.release();
      await Promise.allSettled([running]); await server.close();
    }
  });
}
