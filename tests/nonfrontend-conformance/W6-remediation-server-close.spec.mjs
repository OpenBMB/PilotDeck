import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { RuntimeObservation } from '../../src/agent/runtime/observation/RuntimeObservation.ts';
import { channelRegistration } from '../../src/adapters/channel/protocol/registration.ts';

async function fixture({ closeFailure, failClose = false, sink } = {}) {
  let closes = 0;
  const source = ts.transpileModule(readFileSync('src/cli/pilotdeckServer.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const start = runInNewContext(`${source}\n;startPilotDeckServer`, {
    RuntimeObservation, channelRegistration, logCaughtError() {},
    createChannelRuntimeStatusReporter: () => () => {},
    console: { log() {}, warn() {}, error() {} },
    startGatewayServer: async () => ({ async close() { closes++; if (failClose) throw closeFailure; } }),
  });
  const server = await start({ gateway: {}, pilotHome: '/controlled-unused-home', sessionSearch: {}, entityObservationSink: sink });
  return { server, closes: () => closes };
}

for (const primary of [undefined, null, false, 0, '']) test(`server close retains falsy original Gateway rejection (${String(primary)})`, async () => {
  const { server, closes } = await fixture({ failClose: true, closeFailure: primary });
  const first = server.close(); const second = server.close(); assert.equal(first, second);
  await assert.rejects(first, error => {
    assert.equal(error.name, 'AggregateError'); assert.deepEqual(Array.from(error.errors), [primary]); return true;
  });
  await assert.rejects(server.close()); assert.equal(closes(), 1);
});

test('server close aggregates falsy channel stop and Gateway failures without skipping other handles', async () => {
  const { server, closes } = await fixture({ failClose: true, closeFailure: false });
  const stopped = [];
  for (const [channelKey, failure] of [['telegram', undefined], ['discord', 0]]) {
    await server.hotStartChannel({ channelKey, async start() { return { async stop() { stopped.push(channelKey); throw failure; } }; } });
  }
  await assert.rejects(server.close(), error => {
    assert.deepEqual(Array.from(error.errors), [undefined, 0, false]); return true;
  });
  assert.deepEqual(stopped, ['telegram', 'discord']); assert.equal(closes(), 1);
});

test('synchronous delivery observer close seals admission and waits original accepted delivery before physical stop', async () => {
  let server; let closed; let release; const gate = new Promise(resolve => { release = resolve; });
  const events = []; let reentered = false;
  const f = await fixture({ sink: { emit(record) {
    const change = record.data.entityChange;
    if (change?.entity.type === 'channel.delivery' && change.phase === 'started' && !reentered) {
      reentered = true; events.push('observe'); closed = server.close();
    }
  } } }); server = f.server;
  await server.hotStartChannel({ channelKey: 'telegram', async start() { return { async stop() { events.push('stop'); } }; },
    async deliverCronResultWithResult() { events.push('send'); await gate; events.push('accepted'); return { outcome: 'accepted', platformMessageId: 'original' }; } });
  const delivery = server.deliverCronResultWithResult({ channelKey: 'telegram', runId: 'run', taskId: 'task' });
  assert.equal(closed, server.close());
  let done = false; closed.then(() => { done = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(done, false); assert.deepEqual(events, ['observe', 'send']); assert.equal(f.closes(), 0);
  assert.equal((await server.deliverCronResultWithResult({ channelKey: 'telegram' })).outcome, 'failed');
  release(); assert.deepEqual(await delivery, { outcome: 'accepted', platformMessageId: 'original' }); await closed;
  assert.deepEqual(events, ['observe', 'send', 'accepted', 'stop']); assert.equal(f.closes(), 1);
});
