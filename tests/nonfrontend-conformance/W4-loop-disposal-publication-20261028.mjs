import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentLoop } from '../../src/agent/loop/AgentLoop.js';
import { createSidecarAgentTurnCapabilities } from '../../src/agent/runtime/createSidecarAgentTurnCapabilities.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { isAgentLoopResultUnknownError } from '../../src/agent/modules/transport/operationLedger.js';
import './W2-loop-plugin-disposal-owner-boundary-20261028.spec.ts';
import './W4-loop-disposal-tcp-20261028.mjs';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

function fixture(dispose) {
  const counts = { models: 0, commits: 0, disposals: 0 };
  const config = { provider: 'local', model: 'local', cwd: '/tmp', permissionMode: 'default',
    permissionContext: createDefaultPermissionContext({ cwd: '/tmp', canPrompt: false }),
    agentLoop: { preset: 'minimal', plugins: [{ id: 'owned' }] } };
  const seed = { owned: { version: 1, value: 'previous' } };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: {
      async prepare({ request }) { return { request, provider: 'local', model: 'local' }; },
      async *stream() { counts.models++; yield { type: 'text_delta', text: 'once' }; yield { type: 'message_end', finishReason: 'stop' }; },
    }, toolExecution: { list: () => [], executeAll: async () => [] } },
    context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
      systemPromptParts: [], diagnostics: [], boundaries: [] }) },
  }), [{ id: 'owned', apiVersion: 2, create: () => ({
    snapshot: () => ({ version: 1, value: 'candidate' }),
    dispose() { counts.disposals++; return dispose(); },
  }) }], seed);
  const events = [];
  const iterator = loop.run({ turn: { sessionId: 'session', turnId: 'turn', messages: [] },
    host: { persistence: { onDurableMessage() { counts.commits++; } } } });
  async function run() {
    while (true) { const next = await iterator.next(); if (next.done) return next.value; events.push(next.value); }
  }
  return { loop, seed, events, counts, run, iterator };
}

test('W4 candidate remains private while original disposal waits and publishes only after success', async () => {
  const entered = gate(), held = gate();
  const f = fixture(async () => { entered.release(); await held.promise; });
  const running = f.run();
  try {
    await entered.promise;
    assert.deepEqual(f.loop.snapshotPluginState(), f.seed);
    assert.equal(f.events.filter(x => x.type === 'turn_completed' && x.result.type === 'success').length, 1);
    held.release(); const result = await running;
    assert.deepEqual(result.pluginStateCandidate, { owned: { version: 1, value: 'candidate' } });
    assert.deepEqual(f.loop.snapshotPluginState(), result.pluginStateCandidate);
    assert.deepEqual(f.counts, { models: 1, commits: 1, disposals: 1 });
  } finally { held.release(); await running; }
});

test('W4 disposal deadline retains previous state after late release without replay', async () => {
  const held = gate(); const f = fixture(() => held.promise);
  await assert.rejects(f.run(), isAgentLoopResultUnknownError);
  assert.deepEqual(f.loop.snapshotPluginState(), f.seed);
  held.release(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.loop.snapshotPluginState(), f.seed);
  assert.deepEqual(f.counts, { models: 1, commits: 1, disposals: 1 });
  assert.equal(f.events.filter(x => x.type === 'turn_completed' && x.result.type === 'success').length, 1);
});

for (const primary of [new Error('original execution failure'), false]) {
  test(`W4 primary ${primary === false ? 'false' : 'Error'} survives simultaneous disposal refusal in ordered unknown causes`, async () => {
    const releaseFailure = new Error('original release refusal');
    const f = fixture(() => { throw releaseFailure; });
    f.loop.runOrdered = async function* () { throw primary; };
    await assert.rejects(f.run(), error => {
      assert.ok(isAgentLoopResultUnknownError(error)); assert.ok(error.cause instanceof AggregateError);
      assert.equal(error.cause.errors[0], primary);
      assert.equal(error.cause.errors[1].cause, releaseFailure);
      assert.equal(error.cause.errors[1].failures[0].pluginId, 'owned');
      return true;
    });
    assert.deepEqual(f.loop.snapshotPluginState(), f.seed);
    assert.deepEqual(f.counts, { models: 0, commits: 0, disposals: 1 });
  });
}

test('W4 early iterator return retains generator cleanup and plugin disposal failures', async () => {
  const primary = new Error('generator return failed'), releaseFailure = new Error('release failed');
  const f = fixture(() => { throw releaseFailure; });
  f.loop.runOrdered = async function* () {
    try { yield { type: 'turn_started', sessionId: 'session', turnId: 'turn' }; }
    finally { throw primary; }
  };
  await f.iterator.next();
  await assert.rejects(f.iterator.return(), error => {
    assert.ok(isAgentLoopResultUnknownError(error));
    assert.equal(error.cause.errors[0], primary); assert.equal(error.cause.errors[1].cause, releaseFailure);
    return true;
  });
  assert.deepEqual(f.loop.snapshotPluginState(), f.seed); assert.equal(f.counts.disposals, 1);
});

test('W4 generator cleanup cannot overwrite primary failure when plugin disposal succeeds', async () => {
  const primary = new Error('original next failure'), cleanup = new Error('original return failure');
  const f = fixture(() => {});
  f.loop.runOrdered = () => ({ async next() { throw primary; }, async return() { throw cleanup; } });
  await assert.rejects(f.run(), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [primary, cleanup]);
    return true;
  });
  assert.deepEqual(f.loop.snapshotPluginState(), f.seed); assert.equal(f.counts.disposals, 1);
});
