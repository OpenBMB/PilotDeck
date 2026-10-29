import assert from 'node:assert/strict';
import test from 'node:test';
import { createAgentLoopSidecarRuntimeFactory } from '../../src/agent/modules/transport/agentLoopSidecarClient.js';
import { createDefaultSidecarTurnComposition } from '../../src/agent/modules/transport/sidecarTurnComposition.js';
import { createSidecarModuleComposition } from '../../src/agent/modules/transport/sidecarHostModulePorts.js';
import { createEnterPlanModeTool, createExitPlanModeTool } from '../../src/tool/builtin/planMode.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

function queue() {
  const items = [], waiters = [];
  let closed = false;
  return {
    push(value) { const resolve = waiters.shift(); if (resolve) resolve({ value, done: false }); else items.push(value); },
    close() { closed = true; items.length = 0; for (const resolve of waiters.splice(0)) resolve({ done: true }); },
    [Symbol.asyncIterator]() { return this; },
    next() {
      if (items.length) return Promise.resolve({ value: items.shift(), done: false });
      if (closed) return Promise.resolve({ done: true });
      return new Promise(resolve => waiters.push(resolve));
    },
  };
}

for (const operation of ['execute', 'execute_batch']) {
  for (const outcome of ['success', 'Error', 'false']) {
    test(`W4 sidecar ${operation} awaits original trusted-result observer before response (${outcome})`, async () => {
      const refusal = outcome === 'Error' ? Object.assign(new Error('Original trusted observer refusal'), { code: 'W4_OBSERVER_REFUSED' }) : false;
      const state = { provider: 'p', model: 'm', cwd: '/tmp', permissionMode: 'bypassPermissions',
        permissionContext: createDefaultPermissionContext({ cwd: '/tmp', mode: 'bypassPermissions', canPrompt: false }) };
      const transitions = { config: [], context: [] };
      for (const [object, key, values] of [[state, 'permissionMode', transitions.config], [state.permissionContext, 'mode', transitions.context]]) {
        let value = object[key];
        Object.defineProperty(object, key, { enumerable: true, get: () => value, set(next) { value = next; values.push(next); } });
      }
      const gates = [gate(), gate()], entered = [gate(), gate()], responses = [], originals = [];
      const incoming = queue();
      const calls = [], trace = [], observedReasons = [];
      let observerCalls = 0, identity, ids = 0;
      const modules = createSidecarModuleComposition({
        model: { async prepare({ request }) { return { request, provider: 'p', model: 'm' }; }, async *stream() { assert.fail('No model call'); } },
        toolExecution: { list: () => [], async executeAll(tools) {
          const index = calls.length;
          assert.deepEqual(tools, [{ id: `tool-${index}`, name: index ? 'exit_plan_mode' : 'enter_plan_mode', input: {} }]);
          assert.equal(state.permissionMode, index ? 'plan' : 'bypassPermissions');
          assert.equal(state.permissionContext.mode, state.permissionMode);
          calls.push(tools[0]); trace.push(`execute-${index}`);
          const output = index === 0
            ? await createEnterPlanModeTool().execute({}, { permissionMode: state.permissionMode })
            : await createExitPlanModeTool().execute({ plan_file_path: 'plan.md' }, {
              permissionMode: 'plan', planDirectory: { path: '/plans', resolve: () => '/plans/plan.md', read: () => '# Plan' },
              elicitation: { askUser: async () => ({ type: 'answered', answers: { action: 'execute_plan' } }) },
            });
          const result = { type: 'success', toolCallId: tools[0].id, toolName: tools[0].name,
            data: output.data, content: output.content, startedAt: 'now', completedAt: 'now' };
          originals.push(result);
          return [result];
        } },
      });
      const caps = { capabilitiesVersion: '2.0', agentLoopPlugins: 2,
        methods: [{ name: 'execute', enabled: true, profiles: ['streaming'] }] };
      function finish(failed) {
        incoming.push({ kind: 'event', eventType: 'agent.execute.completed', streamId: 'w4-stream', sequence: 0,
          ...identity, final: true, outcome: failed ? 'failed' : 'completed', payload: { messages: [], result: {
            type: failed ? 'error' : 'success', sessionId: 'session', turnId: 'turn', stopReason: failed ? 'error' : 'completed',
            usage: {}, permissionDenials: [], turns: 1, startedAt: 'now', completedAt: 'now',
          } } });
      }
      const factory = createAgentLoopSidecarRuntimeFactory({
        uuid: () => String(++ids),
        turnComposition(input) {
          const defaultComposition = createDefaultSidecarTurnComposition(input);
          return { forTurn(turn, selectedModules) {
            const selected = defaultComposition.forTurn(turn, selectedModules);
            return { ...selected, capabilityResultObserver: { async onCapabilityResults(results) {
              const index = observerCalls++;
              assert.equal(results.length, 1); assert.equal(results[0], originals[index]);
              assert.equal(results[0].data, originals[index].data);
              assert.equal(results[0].toolCallId, `tool-${index}`);
              trace.push(`observer-enter-${index}`); entered[index].release();
              await gates[index].promise;
              if (outcome !== 'success') {
                try { throw refusal; } catch (reason) {
                  assert.equal(reason, refusal); observedReasons.push(reason); throw reason;
                }
              }
              await selected.capabilityResultObserver.onCapabilityResults(results);
              trace.push(`observer-done-${index}`);
              assert.equal(state.permissionMode, index ? 'bypassPermissions' : 'plan');
              assert.equal(state.permissionContext.mode, state.permissionMode);
            } } };
          } };
        },
        connect() { return {
          send(message) {
            if (message.method === 'hello' || message.method === 'capabilities') {
              incoming.push({ kind: 'response', messageId: `response-${message.method}`, inReplyTo: message.messageId,
                ok: true, protocolVersion: '2.0', moduleId: 'w4-controlled', moduleInstanceId: 'w4-instance',
                connectionGeneration: 'w4-connection', capabilitiesVersion: '2.0',
                payload: message.method === 'capabilities' ? caps : {} });
            } else if (message.method === 'execute') {
              identity = { runId: message.runId, operationId: message.operationId, requestId: message.requestId };
              incoming.push({ kind: 'response', messageId: 'accepted', inReplyTo: message.messageId, requestId: message.requestId,
                ok: true, streamId: 'w4-stream', cursor: 0 });
              // Both calls are queued; the host must not admit the dependent call behind a held observer.
              for (let index = 0; index < 2; index++) incoming.push({ kind: 'request', method: 'module_call', module: 'capability',
                messageId: `module-${index}`, ...identity, payload: { operation, toolCallId: `tool-${index}`,
                  name: index ? 'exit_plan_mode' : 'enter_plan_mode', arguments: {},
                  calls: [{ toolCallId: `tool-${index}`, name: index ? 'exit_plan_mode' : 'enter_plan_mode', arguments: {} }] } });
            } else if (message.kind === 'response') {
              const index = responses.length;
              responses.push(message); trace.push(`response-${index}`);
              assert.equal(message.inReplyTo, `module-${index}`); assert.equal(message.requestId, identity.requestId);
              if (outcome === 'success') {
                assert.equal(message.ok, true);
                const result = operation === 'execute' ? message.payload : message.payload.results[0];
                assert.equal(result, originals[index]);
                assert.equal(result.toolCallId, `tool-${index}`);
                if (index === 1) finish(false);
              } else {
                assert.equal(message.ok, false); assert.equal(message.payload, undefined);
                assert.equal(message.code, outcome === 'Error' ? 'W4_OBSERVER_REFUSED' : 'HOST_MODULE_FAILED');
                assert.equal(message.error.message, outcome === 'Error' ? refusal.message : 'false');
                // End after the failed response; the prequeued dependent call must not execute.
                incoming.close();
              }
            }
          }, receive: () => incoming, close: () => incoming.close(),
        }; },
      });
      const runner = factory({ config: state, sidecarModules: modules });
      const events = [];
      let runnerFailure;
      const running = (async () => {
        try { for await (const event of runner.run({ turn: { sessionId: 'session', turnId: 'turn', messages: [] } })) events.push(event); }
        catch (error) {
          if (outcome === 'success') throw error;
          assert.match(error.message, /Sidecar connection closed before execute reached a terminal event/);
          runnerFailure = error;
        }
      })();
      try {
        await entered[0].promise;
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(responses.length, 0); assert.equal(calls.length, 1);
        assert.deepEqual(transitions, { config: [], context: [] });
        if (outcome !== 'success') {
          gates[0].release(); await running;
          assert.equal(observerCalls, 1); assert.equal(calls.length, 1); assert.equal(responses.length, 1);
          assert.equal(observedReasons[0], refusal);
          assert.ok(runnerFailure);
          assert.equal(responses[0].ok, false);
          assert.equal(responses[0].code, outcome === 'Error' ? 'W4_OBSERVER_REFUSED' : 'HOST_MODULE_FAILED');
          assert.equal(responses[0].error.message, outcome === 'Error' ? refusal.message : 'false');
          assert.deepEqual(transitions, { config: [], context: [] });
          assert.ok(!events.some(event => event.type === 'turn_completed' && event.result.type === 'success'));
        } else {
          gates[0].release(); await entered[1].promise;
          await new Promise(resolve => setImmediate(resolve));
          assert.equal(responses.length, 1); assert.equal(calls.length, 2);
          assert.deepEqual(transitions, { config: ['plan'], context: ['plan'] });
          gates[1].release(); await running;
          assert.deepEqual(transitions, { config: ['plan', 'bypassPermissions'], context: ['plan', 'bypassPermissions'] });
          assert.equal(observerCalls, 2); assert.equal(responses.length, 2);
          assert.deepEqual(trace, ['execute-0', 'observer-enter-0', 'observer-done-0', 'response-0',
            'execute-1', 'observer-enter-1', 'observer-done-1', 'response-1']);
        }
      } finally { for (const held of gates) held.release(); incoming.close(); await running; }
    });
  }
}
