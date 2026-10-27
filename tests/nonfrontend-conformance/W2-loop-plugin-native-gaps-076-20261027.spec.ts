import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LoopPluginRuntime } from '../../src/agent/loop/plugins/LoopPluginRuntime.js';
import { loadLoopPlugins, describeLoopPlugins } from '../../src/agent/loop/plugins/loader.js';
import type { LoopPlugin, LoopPluginState } from '../../src/agent/loop/plugins/protocol.js';
import type { PolicyFrame } from '../../src/agent/loop/plugins/internal.js';

function runtime(plugins: LoopPlugin[], restored: LoopPluginState = {}) {
  return new LoopPluginRuntime({ now: () => new Date(0), services: {} as never, options: [], emitStatus: async () => assert.fail('unexpected status') }, plugins, restored);
}
const input = () => ({ turn: { sessionId: 'session', turnId: 'turn', messages: [] } });

test('076 plugin restore migrates only predecessor state, owns snapshots and rejects future version before create', async () => {
  const restored = { state: { version: 1, value: { count: 4 } } };
  let creates = 0, migrations = 0;
  const plugin: LoopPlugin = { id: 'state', apiVersion: 2, state: { version: 2, migrate(state) {
    migrations++; assert.ok(Object.isFrozen(state));
    return { version: 2, value: { count: Number((state.value as { count: number }).count) + 1 } };
  } }, create({ state }) { assert.ok(state); creates++; return { snapshot: () => state }; } };
  const r = runtime([plugin], restored); restored.state.value.count = 99;
  await r.initialize(input());
  const snapshot = r.snapshot(); assert.deepEqual(snapshot.state, { version: 2, value: { count: 5 } });
  (snapshot.state.value as { count: number }).count = 900;
  assert.deepEqual(r.snapshot().state, { version: 2, value: { count: 5 } });
  await r.dispose();
  const future = runtime([plugin], { state: { version: 3, value: {} } });
  await assert.rejects(future.initialize(input()), /failed during create/);
  assert.equal(creates, 1); assert.equal(migrations, 1); await future.dispose();
});

test('076 plugin pending create cancellation disposes late original instance once and closed runtime rejects new admission', async () => {
  let release!: () => void, entered!: () => void, disposed = 0;
  const gate = new Promise<void>(r => { release = r; });
  const ready = new Promise<void>(r => { entered = r; });
  const controller = new AbortController();
  const r = runtime([{ id: 'late', apiVersion: 2, async create() { entered(); await gate; return { dispose() { disposed++; } }; } }]);
  const turn = { ...input(), execution: { abortSignal: controller.signal } };
  const pending = r.initialize(turn); const rejection = assert.rejects(pending, /failed during create/);
  await ready; controller.abort(); await rejection;
  await r.dispose(); release(); await new Promise(resolve => setImmediate(resolve));
  await r.dispose(); assert.equal(disposed, 1);
  await assert.rejects(r.initialize(input()), /closed/);
  await assert.rejects(r.dispatch('beforeRequest', { input: turn, messages: [] }).next(), /closed/);
});

test('076 plugin runtime preserves prior yielded effect, closes generator once and never promotes a forbidden commit event', async () => {
  let closed = 0, later = 0;
  const r = runtime([
    { id: 'candidate', apiVersion: 2, create: () => ({ hooks: { async *beforeRequest() {
      try {
        yield { type: 'structuredOutput', value: { accepted: 1 } };
        yield { type: 'event', event: { type: 'turn_completed' } as never };
        return {};
      } finally { closed++; }
    } } }) },
    { id: 'later', apiVersion: 2, create: () => ({ order: { beforeRequest: { after: ['candidate'] } }, hooks: { beforeRequest() { later++; return {}; } } }) },
  ]);
  const frame: PolicyFrame = { input: input(), messages: [] };
  const events: unknown[] = []; r.subscribeUnitEvents(event => { events.push(event); });
  await r.initialize(frame.input, 'original-run');
  const stream = r.dispatch('beforeRequest', frame); const outcome = await stream.next();
  assert.equal(outcome.done, true); assert.equal(outcome.value.type, 'stop');
  assert.deepEqual(frame.structuredOutput, { accepted: 1 }); assert.equal(closed, 1); assert.equal(later, 0);
  assert.deepEqual(events.map(e => (e as {type: string}).type), ['started','failed','skipped']);
  assert.equal((events[0] as {invocationId: string}).invocationId, (events[1] as {invocationId: string}).invocationId);
  await r.dispose();
});

test('076 plugin loader refuses missing or mismatched selected identity before module import and uses selected local ESM', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'w2-076-loader-'));
  const directory = join(cwd, '.pilotdeck', 'plugins', 'selected'); await mkdir(directory, { recursive: true });
  await writeFile(join(directory,'plugin.json'), JSON.stringify({ name: 'selected', version: '1', agentLoop: { apiVersion: 2, entry: './loop.mjs' } }));
  await writeFile(join(directory,'loop.mjs'), 'globalThis.__w2LoaderImports=(globalThis.__w2LoaderImports??0)+1;export default {id:"selected",apiVersion:2,create(){return {}}}');
  const config = { plugins: [{ id: 'selected' }] };
  const selected = await describeLoopPlugins(config,cwd);
  await assert.rejects(loadLoopPlugins(config,cwd,[{ ...selected[0], version: 'wrong' }]), /versions/);
  await assert.rejects(loadLoopPlugins({ plugins: [{ id: 'missing' }] },cwd), /not installed/);
  assert.equal((globalThis as {__w2LoaderImports?:number}).__w2LoaderImports, undefined);
  const plugins = await loadLoopPlugins(config,cwd,selected);
  assert.equal(plugins[0].id,'selected'); assert.equal((globalThis as {__w2LoaderImports?:number}).__w2LoaderImports,1);
});
