import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { spawnManaged, stopProcessTree, listProcesses } from '../../ui/server/utils/processTree.js';

const modulePath = process.env.W6_SUPERVISOR_BASELINE ?? path.resolve('ui/server/webRuntimeSupervisor.js');
const { createRuntimeSupervisor } = await import(pathToFileURL(modulePath));
const KEY = Symbol.for('pilotdeck.processScope');
const tick = () => new Promise(resolve => setImmediate(resolve));
const gate = () => { let release; const promise = new Promise(done => { release = done; }); return { promise, release }; };

function controlled({ failStop = false } = {}) {
  const entered = gate(); const release = gate(); const children = []; const exits = []; let stops = 0;
  const supervisor = createRuntimeSupervisor({ env: {}, localSopConfig: () => null, processLike: new EventEmitter(), exists: () => false,
    spawnImpl() { const child = Object.assign(new EventEmitter(), { [KEY]: {}, exitCode: null, connected: true, states: [] }); child.send = value => child.states.push(value); child.kill = () => { child.legacyKills = (child.legacyKills ?? 0) + 1; queueMicrotask(() => child.emit('close', null, 'SIGTERM')); }; children.push(child); return child; },
    async stopProcessTreeImpl(child) { assert.ok(children.includes(child)); stops++; entered.release(); await release.promise; if (failStop) throw false; child[KEY].stopped = true; },
    exit: code => exits.push(code), log() {}, error() {}, waitForPortImpl: async () => {},
  });
  supervisor.run(); return { supervisor, entered, release, children, exits, get stops() { return stops; } };
}

test('Supervisor managed stop retains original child until scoped cleanup settles', async () => {
  const f = controlled(); let pending;
  try {
    pending = f.supervisor.stop('SIGINT'); let settled = false; void pending.then(() => { settled = true; }, () => { settled = true; });
    await tick(); assert.equal(f.stops, 1); assert.equal(f.supervisor.child, f.children[0]); assert.equal(settled, false);
    assert.equal(f.supervisor.stop('SIGINT'), pending); f.release.release(); await pending;
    assert.equal(f.supervisor.children.size, 0); assert.deepEqual(f.exits, [0]);
    assert.equal(f.children[0].legacyKills, undefined);
  } finally { f.release.release(); await pending?.catch(() => {}); }
});

test('Supervisor managed cleanup failure retains exact failure and original owner without exit', async () => {
  const f = controlled({ failStop: true }); let pending;
  try {
    pending = f.supervisor.stop('SIGTERM'); const result = pending.then(value => ({ value }), error => ({ error }));
    await tick(); assert.equal(f.stops, 1); f.release.release(); const outcome = await result;
    assert.ok('error' in outcome); assert.equal(outcome.error, false); assert.equal(f.supervisor.child, f.children[0]); assert.equal(f.children[0][KEY].stopped, undefined);
    assert.deepEqual(f.exits, []); assert.equal(f.supervisor.stop('SIGTERM'), pending);
  } finally { f.release.release(); await pending?.catch(() => {}); }
});

test('Supervisor worker managed-exit initiates cleanup before guardian close', async () => {
  const f = controlled();
  try {
    f.children[0].emit('managed-exit', 2, null); await tick(); assert.equal(f.stops, 1); assert.equal(f.supervisor.child, f.children[0]); assert.deepEqual(f.exits, []);
    const pending = f.supervisor.stop('SIGINT'); f.release.release(); await pending; assert.equal(f.supervisor.children.size, 0); assert.deepEqual(f.exits, [0]);
  } finally { f.release.release(); await f.supervisor.stop('SIGINT').catch(() => {}); }
});

for (const mode of ['shutdown', 'worker-exit', 'restart']) test(`Supervisor scope protocol preserves native IPC and drains this test service descendants ${mode}`, { skip: Boolean(process.env.W6_SUPERVISOR_BASELINE) }, async () => {
  const root = await mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'supervisor-managed-'));
  const previousTmp = process.env.TMPDIR; process.env.TMPDIR = root;
  const owned = []; const messages = []; const exits = []; let notify;
  let restartRequested = mode === 'restart';
  const received = () => new Promise(resolve => { notify = resolve; });
  const descendant = 'process.on("SIGTERM",()=>{});process.send({pid:process.pid});setInterval(()=>{},1000)';
  const script = `const {spawn}=require('node:child_process');const c=spawn(process.execPath,['-e',${JSON.stringify(descendant)}],{stdio:['ignore','ignore','ignore','ipc']});c.on('message',value=>process.send({ready:true,worker:process.pid,descendant:value.pid}));process.on('message',message=>{if(message.exit)process.exit(2);else process.send({echo:message})});setInterval(()=>{},1000);`;
  const supervisor = createRuntimeSupervisor({ env: {}, localSopConfig: () => null, processLike: new EventEmitter(), exists: () => restartRequested, unlink() { restartRequested = false; },
    spawnImpl(_command, _args, options) { if (owned.length) { assert.equal(owned.at(-1)[KEY].stopped, true); assert.equal(existsSync(owned.at(-1)[KEY].directory), false); } const child = spawnManaged(process.execPath, ['-e', script], { ...options, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: { ...options.env, TMPDIR: root } }); owned.push(child); child.stdout.resume(); child.stderr.resume(); child.on('message', message => { messages.push(message); notify?.(); }); return child; },
    stopProcessTreeImpl: (child, options) => stopProcessTree(child, { ...options, graceMs: 30, forceMs: 2000 }),
    exit: code => exits.push(code), log() {}, error() {},
  });
  try {
    let next = received(); supervisor.run(); await next; const ready = messages.find(message => message.ready); assert.ok(ready);
    next = received(); supervisor.child.send({ request: 'original IPC' }); await next; assert.deepEqual(messages.at(-1), { echo: { request: 'original IPC' } });
    const child = supervisor.child; const directory = child[KEY].directory; assert.ok(directory.startsWith(root)); assert.equal(existsSync(directory), true);
    if (mode === 'restart') {
      next = received(); child.send({ exit: true }); await next;
      assert.equal(owned.length, 2); assert.notEqual(supervisor.child, child); assert.deepEqual(exits, []);
      await supervisor.stop('SIGINT');
    }
    else if (mode === 'worker-exit') { child.send({ exit: true }); await new Promise(resolve => child.once('managed-exit', resolve)); await supervisor.stop('SIGINT'); }
    else await supervisor.stop('SIGINT');
    assert.equal(supervisor.children.size, 0); assert.equal(child[KEY].stopped, true); assert.equal(existsSync(directory), false); assert.deepEqual(exits, [0]);
    const rows = await listProcesses(); for (const pid of [...messages.filter(value => value.ready).flatMap(value => [value.worker, value.descendant]), ...owned.map(value => value.pid)]) assert.equal(rows.some(row => row.pid === pid && !row.zombie), false);
  } finally {
    const failures = [];
    for (const child of owned) { try { await stopProcessTree(child, { graceMs: 30, forceMs: 2000 }); } catch (error) { failures.push(error); } child.stdout?.destroy(); child.stderr?.destroy(); }
    if (previousTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previousTmp;
    if (failures.length) throw new AggregateError(failures, `Owned process cleanup unconfirmed; retained ${root}`);
    await rm(root, { recursive: true, force: true });
  }
});

test('Supervisor managed shutdown waits all owned siblings before preserving original failure', async () => {
  const held = gate(); const children = []; const original = new Error('original scope exit unconfirmed'); const exits = [];
  const supervisor = createRuntimeSupervisor({ mode: 'dev', env: {}, localSopConfig: () => null, processLike: new EventEmitter(), exists: () => false,
    spawnImpl() { const child = Object.assign(new EventEmitter(), { [KEY]: {}, connected: true, send() {} }); children.push(child); return child; },
    async stopProcessTreeImpl(child) { if (child === children[1]) throw original; await held.promise; child[KEY].stopped = true; },
    exit: code => exits.push(code), log() {}, error() {},
  });
  supervisor.run(); let settled = false; const pending = supervisor.stop('SIGTERM').then(value => ({ value }), error => ({ error })); void pending.then(() => { settled = true; });
  try { await tick(); assert.equal(settled, false); assert.equal(supervisor.children.size, 2); held.release(); const result = await pending; assert.equal(result.error, original); assert.equal(supervisor.children.size, 1); assert.equal(supervisor.children.get('client'), children[1]); assert.deepEqual(exits, []); }
  finally { held.release(); await pending; }
});
