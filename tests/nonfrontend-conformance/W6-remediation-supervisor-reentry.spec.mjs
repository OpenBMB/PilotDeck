import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createRuntimeSupervisor } from '../../ui/server/webRuntimeSupervisor.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const children = []; const exits = []; let onKill; let onSend;
  const supervisor = createRuntimeSupervisor({ env: {}, localSopConfig: () => null, processLike: new EventEmitter(), exists: () => false,
    spawnImpl() {
      const child = Object.assign(new EventEmitter(), { exitCode: null, signalCode: null, connected: true, killed: false });
      child.kill = () => { child.killed = true; onKill?.(child); };
      child.send = message => onSend?.(message);
      children.push(child); return child;
    }, waitForPortImpl: async () => {}, exit: code => exits.push(code), log() {}, error() {},
  });
  supervisor.run();
  return { supervisor, children, exits, set onKill(value) { onKill = value; }, set onSend(value) { onSend = value; } };
}
const ready = child => child.emit('message', { type: 'pilotdeck:configuration-state', configuration: { state: 'ready' } });
async function cleanup(f) {
  f.onKill = child => queueMicrotask(() => child.emit('close', 0, null));
  const pending = f.supervisor.stop('SIGINT');
  for (const child of f.children) child.emit('close', 0, null);
  await pending;
}

for (const critical of [false, true]) test(`Supervisor reentrant stop joins held ${critical ? 'critical' : 'explicit'} cleanup`, async () => {
  const f = fixture(); let nested; let nestedSettled = false; let outer;
  f.onKill = () => { nested = f.supervisor.stop('SIGINT'); void nested.then(() => { nestedSettled = true; }); };
  try {
    if (critical) f.children[0].emit('error', new Error('original startup failure'));
    else outer = f.supervisor.stop('SIGINT');
    await tick(); assert.ok(nested); assert.equal(nestedSettled, false); assert.deepEqual(f.exits, []);
    f.children[0].emit('close', 0, null); await (outer ?? nested); await nested;
    assert.equal(f.supervisor.children.size, 0); assert.deepEqual(f.exits, [0]);
  } finally { await cleanup(f); }
});

for (const mode of ['invalid', 'shutdown', 'retry']) test(`Supervisor starting IPC reentry ${mode} preserves launch admission`, async () => {
  const f = fixture(); let entered = false; let stop;
  f.onSend = message => {
    if (message.state !== 'starting' || entered) return;
    entered = true;
    if (mode === 'invalid') f.children[0].emit('message', { type: 'pilotdeck:configuration-state', configuration: { state: 'invalid' } });
    else if (mode === 'shutdown') stop = f.supervisor.stop('SIGINT');
    else f.children[0].emit('message', { type: 'pilotdeck:retry-gateway' });
  };
  try {
    ready(f.children[0]); await tick();
    assert.equal(entered, true); assert.equal(f.children.length, mode === 'retry' ? 2 : 1);
  } finally { await cleanup(f); await stop; }
});

for (const [index, failure] of [false, null, undefined, 0, '', new Error('original signal failure')].entries()) {
  test(`Supervisor injected kill rejection ${index} retains failure and original owner`, async () => {
    const f = fixture(); f.onKill = () => { throw failure; };
    const pending = f.supervisor.stop('SIGTERM');
    const result = await pending.then(value => ({ value }), error => ({ error }));
    assert.ok('error' in result); assert.equal(result.error, failure);
    assert.equal(f.supervisor.child, f.children[0]); assert.equal(f.supervisor.children.size, 1);
    assert.deepEqual(f.exits, []); assert.equal(f.supervisor.stop('SIGTERM'), pending);
    f.children[0].emit('close', 0, null); await tick();
    assert.equal(f.supervisor.child, f.children[0]);
  });
}

for (const stage of ['server', 'client', 'gateway', 'sop', 'sop-server']) {
  test(`Supervisor synchronous ${stage} launch failure settles original owned children`, async () => {
    const children = []; const exits = []; const errors = []; let fail = true; let launches = 0;
    const failure = new Error(`original ${stage} launch failure`);
    const failAt = ['client', 'gateway', 'sop-server'].includes(stage) ? 2 : 1;
    const supervisor = createRuntimeSupervisor({ mode: stage === 'client' ? 'dev' : 'start-built', env: {}, localSopConfig: () => stage.startsWith('sop') ? {} : null,
      processLike: new EventEmitter(), exists: () => false, waitForPortImpl: async () => {}, exit: code => exits.push(code), log() {}, error: message => errors.push(message),
      spawnImpl() {
        launches++;
        if (launches === failAt && fail) throw failure;
        const child = Object.assign(new EventEmitter(), { exitCode: null, connected: true, killed: false, states: [] });
        child.send = message => child.states.push(message); child.kill = () => { child.killed = true; };
        children.push(child); return child;
      },
    });
    try {
      assert.doesNotThrow(() => supervisor.run());
      if (stage === 'gateway') assert.doesNotThrow(() => ready(children[0]));
      if (stage === 'sop-server') assert.doesNotThrow(() => children[0].emit('message', { type: 'pilotdeck:sop-ready', publishToken: 'fixture' }));
      await tick(); assert.ok(errors.some(message => message.includes(failure.message)));
      if (stage === 'gateway') {
        assert.equal(supervisor.child, children[0]); assert.equal(supervisor.children.has('gateway'), false); assert.deepEqual(exits, []);
        assert.ok(children[0].states.some(message => message.state === 'error' && message.error.includes(failure.message)));
        fail = false; children[0].emit('message', { type: 'pilotdeck:retry-gateway' }); await tick();
        assert.equal(supervisor.children.get('gateway'), children[1]);
      } else {
        assert.deepEqual(exits, children.length ? [] : [1]);
        for (const child of children) { assert.equal(child.killed, true); child.emit('close', 0, null); }
        await tick(); assert.deepEqual(exits, [1]); assert.equal(supervisor.children.size, 0);
      }
    } finally {
      const pending = supervisor.stop('SIGINT'); for (const child of children) child.emit('close', 0, null); await pending;
    }
  });
}

for (const name of ['server', 'gateway']) test(`Supervisor retiring ${name} error cannot reenter cleanup or duplicate exit`, async () => {
  const f = fixture(); const kills = new Map();
  if (name === 'gateway') ready(f.children[0]);
  const target = f.supervisor.children.get(name);
  f.onKill = child => {
    kills.set(child, (kills.get(child) ?? 0) + 1);
    if (child === target && kills.get(child) === 1) child.emit('error', new Error('original shutdown error'));
  };
  try {
    const pending = f.supervisor.stop('SIGINT'); await tick();
    assert.equal(kills.get(target), 1); assert.deepEqual(f.exits, []);
    for (const child of f.children) child.emit('close', 0, null);
    await pending; await tick(); assert.deepEqual(f.exits, [0]); assert.equal(f.supervisor.children.size, 0);
  } finally { await cleanup(f); }
});
