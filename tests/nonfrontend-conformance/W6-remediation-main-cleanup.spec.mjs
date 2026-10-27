import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function fixture({ channelFailure, failChannel = false, gatewayFailure, failGateway = false,
  knowledgeFailure, failKnowledge = false, tui = false } = {}) {
  const events = []; let release; let disposeWithKnowledge;
  const channelGate = new Promise(resolve => { release = resolve; });
  const process = Object.assign(new EventEmitter(), { argv: [], env: {}, cwd: () => '/controlled-project', stdin: { isTTY: true } });
  const source = ts.transpileModule(readFileSync('src/cli/pilotdeck.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, '').replace('await installGlobalProxy();', '')
    .replace(/main\(\)\.catch\([\s\S]*$/, '');
  const gateway = { kind: 'selected-gateway' };
  const config = { gateway: {}, modules: {}, model: {}, agent: {} };
  const context = {
    process, resolve: value => value, console: { log() {}, error() {}, warn() {} }, logCaughtError() {},
    loadPilotConfig: () => ({ config }), resolvePilotHome: () => '/controlled-home',
    createLocalGateway: () => ({ gateway, ready: Promise.resolve(), configStore: {},
      async dispose() { events.push('gateway'); if (failGateway) throw gatewayFailure; } }),
    CliChannel: class { async start({ gateway: selected }) {
      assert.equal(selected, gateway); events.push('channel'); await channelGate;
      if (failChannel) throw channelFailure;
    } },
    TuiChannel: class { async start({ gateway: selected }) {
      events.push(selected === gateway ? 'tui' : 'fallback');
      if (selected === gateway) { await channelGate; if (failChannel) throw channelFailure; }
    } },
    createTelemetryCollector: () => ({}), RuntimeEntityStore: class {}, RuntimeObservation: class {},
    createProjectSessionDataPlane: () => ({}), createProjectSessionTranscriptReader: () => ({}),
    ProjectAutomationBundle: class { getInitialGatewayOptions() { return {}; } attach() {} },
    AbortController,
    startLocalKnowledgeRuntime: async () => ({ async stop() { events.push('knowledge'); if (failKnowledge) throw knowledgeFailure; } }),
    PilotDeckServerBootstrapBundle: class {
      constructor(options) { disposeWithKnowledge = options.disposeGateway; }
      async startAutomation() {}
      async run(operation) { await operation(); throw new Error('controlled stop after boot composition'); }
    },
  };
  const main = runInNewContext(`${source}\n;main`, context);
  return { main: argv => main(argv ?? (tui ? ['tui'] : [])), release, events, get disposeWithKnowledge() { return disposeWithKnowledge; } };
}

for (const tui of [false, true]) test(`main ${tui ? 'TUI' : 'CLI'} retains local Gateway until channel settles then disposes once`, async () => {
  const f = fixture({ tui }); const result = f.main();
  await Promise.resolve(); assert.deepEqual(f.events, [tui ? 'tui' : 'channel']);
  f.release(); await result;
  assert.deepEqual(f.events, [tui ? 'tui' : 'channel', 'gateway']);
});

for (const primary of [new Error('original channel'), undefined, false]) test(`main CLI preserves channel failure through failing Gateway disposal (${String(primary)})`, async () => {
  const cleanup = new Error('original gateway cleanup');
  const f = fixture({ failChannel: true, channelFailure: primary, failGateway: true, gatewayFailure: cleanup });
  const result = f.main(); f.release();
  await assert.rejects(result, error => {
    assert.equal(error.name, 'AggregateError'); assert.equal(error.cause, primary);
    assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
  });
  assert.deepEqual(f.events, ['channel', 'gateway']);
});

test('TUI releases failed local channel before fallback and propagates cleanup failure without another channel', async () => {
  const primary = new Error('original TUI'); const cleanup = new Error('original cleanup');
  const f = fixture({ tui: true, failChannel: true, channelFailure: primary, failGateway: true, gatewayFailure: cleanup });
  const result = f.main(); f.release();
  await assert.rejects(result, error => error.name === 'AggregateError' && error.cause === primary);
  assert.deepEqual(f.events, ['tui', 'gateway']);
});

test('TUI fallback begins after successful local release', async () => {
  const f = fixture({ tui: true, failChannel: true, channelFailure: new Error('original TUI') });
  const result = f.main(); f.release(); await result;
  assert.deepEqual(f.events, ['tui', 'gateway', 'fallback']);
});

for (const primary of [new Error('original gateway'), undefined, false]) test(`server cleanup drains knowledge and retains both original failures (${String(primary)})`, async () => {
  const cleanup = new Error('original knowledge');
  const f = fixture({ failGateway: true, gatewayFailure: primary, failKnowledge: true, knowledgeFailure: cleanup });
  await assert.rejects(f.main(['server']), /controlled stop after boot composition/);
  await assert.rejects(f.disposeWithKnowledge(), error => {
    assert.equal(error.name, 'AggregateError'); assert.equal(error.cause, primary);
    assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
  });
  assert.deepEqual(f.events, ['gateway', 'knowledge']);
});
