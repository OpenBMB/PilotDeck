import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { AgentLoop } from '../../src/agent/loop/AgentLoop.js';
import { createAgentSessionWithStorage } from '../../src/agent/session/createAgentSession.js';
import { createSidecarAgentTurnCapabilities } from '../../src/agent/runtime/createSidecarAgentTurnCapabilities.js';
import type { AgentLoopRuntimeFactory } from '../../src/agent/runtime/AgentLoopRuntimeFactory.js';
import type { AgentRuntimeConfig } from '../../src/agent/runtime/AgentRuntimeConfig.js';
import type { LoopPlugin } from '../../src/agent/loop/plugins/protocol.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { resumeAgentSession } from '../../src/session/resume/resumeAgentSession.js';
import { readLoopPluginStateHistory } from '../../src/session/plugins/LoopPluginStateHistory.js';
import { forkWebSession } from '../../src/web/server/forkSession.js';

function fixture(root: string) {
  const counters = { factories: 0, creates: [] as number[], applies: 0, sends: 0, initial: undefined as unknown };
  const config: AgentRuntimeConfig = { provider: 'fixture', model: 'fixture', cwd: root, permissionMode: 'default',
    isSubagent: true, permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }),
    agentLoop: { preset: 'minimal', plugins: [{ id: 'snapshot-once' }] } };
  const plugin: LoopPlugin = { id: 'snapshot-once', apiVersion: 2, create: ({ state }) => {
    const restored = state?.value;
    assert.ok(restored === undefined || typeof restored === 'number');
    let count = restored ?? 0;
    counters.creates.push(count);
    return { hooks: { beforeRequest() {
      counters.applies++;
      count++;
      return { effects: [{ type: 'commitMessage', message: { role: 'user', content: [{ type: 'text', text: `plugin-apply:${count}` }] } }] };
    } }, snapshot: () => ({ version: 1, value: count }) };
  } };
  const agentLoopFactory: AgentLoopRuntimeFactory = input => {
    counters.factories++;
    counters.initial = structuredClone(input.pluginState);
    const loop = new AgentLoop(input.config, createSidecarAgentTurnCapabilities(input.config, { ports: {
      model: { prepare: async ({ request }) => ({ request, provider: 'fixture', model: 'fixture' }), async *stream() {
        counters.sends++;
        yield { type: 'text_delta', text: 'controlled answer' };
        yield { type: 'message_end', finishReason: 'stop' };
      } }, toolExecution: { list: () => [], executeAll: async () => { throw new Error('No tools selected'); } },
    } }), [plugin], input.pluginState);
    return { snapshotFileState: () => input.seedState ?? {}, run: options => loop.run(options) };
  };
  const dependencies = { router: { async decide(): Promise<never> { throw new Error('No host routing selected'); },
    async *execute(): AsyncGenerator<never, never> { throw new Error('No host model selected'); },
    async *stream(): AsyncGenerator<never, never> { throw new Error('No host model selected'); } },
    tools: { registry: Object.assign(new ToolRegistry(), { list: () => [] }) } };
  return { config, dependencies, agentLoopFactory, counters };
}

async function coldWorker() {
  const root = process.env.W2_SESSION_ROOT!, sessionId = process.env.W2_SESSION_ID!;
  const expected = Number(process.env.W2_SESSION_COUNT);
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const before = (await storage.persistence.load()).entries;
  const f = fixture(root);
  const resumed = await resumeAgentSession({ sessionId, storage, ...f, collectFileArtifacts: false });
  try {
    assert.equal(f.counters.factories, 1);
    assert.deepEqual(f.counters.initial, { 'snapshot-once': { version: 1, value: expected } });
    assert.deepEqual(f.counters.creates, []);
    assert.equal(f.counters.applies, 0);
    assert.equal(f.counters.sends, 0);
    assert.deepEqual((await storage.persistence.load()).entries, before, 'Recovery alone must not append or apply');
    const turnId = `continued-${expected}`;
    for await (const event of resumed.session.submit({ type: 'text', text: 'explicit continuation' }, { turnId })) {
      if (event.type === 'turn_completed') assert.equal(event.result.type, 'success');
    }
    assert.deepEqual(f.counters.creates, [expected]);
    assert.equal(f.counters.applies, 1);
    assert.equal(f.counters.sends, 1);
    const after = (await storage.persistence.load()).entries;
    assert.deepEqual(after.slice(0, before.length), before);
    const additions = after.slice(before.length);
    assert.equal(additions.filter(e => e.type === 'turn_result').length, 1);
    assert.equal(additions.filter(e => e.type === 'durable_message' && e.message.content.some(b => b.type === 'text' && b.text === `plugin-apply:${expected + 1}`)).length, 1);
    const tail = after.at(-1)!;
    const state = readLoopPluginStateHistory(after, sessionId, { entryId: tail.entryId!, sequence: tail.sequence });
    assert.equal(state.status, 'restored');
    if (state.status === 'restored') assert.deepEqual(state.snapshot.state, { 'snapshot-once': { version: 1, value: expected + 1 } });
  } finally { await resumed.handle.dispose(); }
  const stable = (await storage.persistence.load()).entries;
  const nextStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const next = fixture(root);
  const reopened = await resumeAgentSession({ sessionId, storage: nextStorage, ...next, collectFileArtifacts: false });
  try {
    assert.deepEqual(next.counters.initial, { 'snapshot-once': { version: 1, value: expected + 1 } });
    assert.equal(next.counters.applies, 0);
    assert.equal(next.counters.sends, 0);
    assert.deepEqual((await nextStorage.persistence.load()).entries, stable);
  } finally { await reopened.handle.dispose(); }
  console.log('W2_SESSION_RESULT ' + JSON.stringify({ expected, applied: 1, sends: 1, recoveryAppend: 0, reopenApply: 0 }));
}

if (process.env.W2_SESSION_COLD_WORKER === '1') {
  await coldWorker();
} else {
  test('076 actual Session and public fork cold processes restore selected plugin snapshot without replaying apply', async () => {
    const root = await mkdtemp(join(tmpdir(), 'w2-session-fork-'));
    const sessionId = 'web:w2-plugin-source';
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.restore();
    const f = fixture(root);
    const created = createAgentSessionWithStorage({ sessionId, storage, transcript: storage.transcript, ...f, collectFileArtifacts: false });
    try {
      for (const turnId of ['first', 'second']) {
        let completed = 0;
        for await (const event of created.session.submit({ type: 'text', text: turnId }, { turnId })) {
          if (event.type === 'turn_completed') { assert.equal(event.result.type, 'success'); completed++; }
        }
        assert.equal(completed, 1);
      }
      assert.deepEqual(f.counters.creates, [0, 1]);
      assert.equal(f.counters.applies, 2);
    } finally { await created.handle.dispose(); }
    const original = (await storage.persistence.load()).entries;
    const snapshots = original.filter(e => e.type === 'session_metadata' && e.metadata.loopPluginStateHistory);
    assert.equal(snapshots.length, 2);
    const cut = snapshots[0]!;
    assert.ok(cut.entryId);
    const fork = await forkWebSession({ sessionKey: sessionId, fromEntryId: cut.entryId }, { projectRoot: root, pilotHome: root });
    assert.deepEqual(fork.recovery?.plugins, { status: 'restored', entryId: cut.entryId, sequence: cut.sequence });
    const targetStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: fork.newSessionKey });
    const target = (await targetStorage.persistence.load()).entries;
    assert.equal(target.some(e => e.entryId === snapshots[1]!.entryId), false);
    assert.deepEqual(target.filter(e => e.type === 'session_metadata' && e.metadata.loopPluginStateHistory).map(e => e.entryId), [cut.entryId]);
    await targetStorage.dispose();
    assert.deepEqual((await storage.persistence.load()).entries, original, 'Fork must retain original source history');
    for (const [id, expected] of [[sessionId, 2], [fork.newSessionKey, 1]] as const) {
      const child = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url)], {
        cwd: process.cwd(), env: { ...process.env, W2_SESSION_COLD_WORKER: '1', W2_SESSION_ROOT: root, W2_SESSION_ID: id, W2_SESSION_COUNT: String(expected) },
        encoding: 'utf8', timeout: 30000,
      });
      assert.equal(child.status, 0, child.stdout + child.stderr);
      assert.equal(child.signal, null);
      const line = child.stdout.split('\n').find(l => l.startsWith('W2_SESSION_RESULT '));
      assert.ok(line);
      assert.deepEqual(JSON.parse(line.slice('W2_SESSION_RESULT '.length)), { expected, applied: 1, sends: 1, recoveryAppend: 0, reopenApply: 0 });
    }
  });
}
