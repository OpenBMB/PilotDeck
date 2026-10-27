import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import identities from '../../ui/server/utils/processIdentity.cjs';

const worker = new URL('./W8-plugin-runtime-worker.mjs', import.meta.url);
async function fixture(action) {
  const home = mkdtempSync(join(tmpdir(), 'w8-plugin-runtime-'));
  const directory = join(home, '.pilotdeck/plugins/fixture');
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({ name: 'fixture', displayName: 'Fixture', entry: 'index.js', server: 'server.mjs' }));
  writeFileSync(join(home, '.pilotdeck/plugins.json'), JSON.stringify({ fixture: { enabled: false } }));
  writeFileSync(join(directory, 'server.mjs'), `import http from 'node:http'; import fs from 'node:fs';
fs.writeFileSync(${JSON.stringify(join(home, 'plugin.pid'))}, String(process.pid));
const server = http.createServer((req,res)=>res.end('fixture'));
server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({ready:true,port:server.address().port})));
process.on('SIGTERM',()=>server.close(()=>process.exit(0)));`);
  const workers = [];
  let pluginIdentity;
  const start = async (fault) => {
    const env = { ...process.env, HOME: home, ...(fault ? { W8_CONFIG_FAILURE: fault } : {}) };
    delete env.NODE_OPTIONS;
    const child = spawn(process.execPath, [worker.pathname], { env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
    const done = once(child, 'exit').then(([code, signal]) => ({ code, signal, stdout, stderr }));
    const state = { child, done }; workers.push(state);
    const ready = await Promise.race([once(child, 'message').then(([value]) => value),
      done.then(result => { throw new Error(`Worker exited before ready: ${JSON.stringify(result)}`); })]);
    assert.equal(ready.type, 'ready');
    state.url = `http://127.0.0.1:${ready.port}/plugins`;
    state.command = async message => { const result = once(child, 'message'); child.send(message); return (await result)[0]; };
    state.request = async (path, method = 'GET', body) => {
      const response = await fetch(state.url + path, { method, headers: { 'content-type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(25000) });
      if (existsSync(join(home, 'plugin.pid'))) pluginIdentity = identities.getProcessIdentity(Number(readFileSync(join(home, 'plugin.pid'), 'utf8')));
      const text = await response.text();
      return { status: response.status, body: response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : text };
    };
    return state;
  };
  try { await action({ home, directory, start, config: () => JSON.parse(readFileSync(join(home, '.pilotdeck/plugins.json'), 'utf8')) }); }
  finally {
    for (const { child, done } of workers.reverse()) {
      if (child.exitCode === null && child.signalCode === null) child.send('shutdown');
      const timer = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }, 15000);
      try { await done; } finally { clearTimeout(timer); }
    }
    if (pluginIdentity && identities.sameProcess(pluginIdentity, identities.getProcessIdentity(pluginIdentity.pid))) {
      process.kill(pluginIdentity.pid, 'SIGTERM');
      for (let i = 0; i < 100 && identities.getProcessIdentity(pluginIdentity.pid); i++) await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(identities.getProcessIdentity(pluginIdentity.pid), undefined, 'owned fixture plugin must exit');
    }
    rmSync(home, { recursive: true, force: true });
  }
}

test('real independent Web routers refuse conflicting runtime/config/file operations before side effects', { timeout: 30000 }, async () => {
  await fixture(async ({ start, directory, config }) => {
    const owner = await start(), other = await start();
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    assert.equal((await owner.request('/fixture/rpc/ping')).status, 200);
    for (const [path, method, body] of [['/fixture/enable', 'PUT', { enabled: false }], ['/fixture', 'DELETE'],
      ['/fixture/update', 'POST'], ['/fixture/rpc/ping', 'GET'], ['/install', 'POST', { url: 'https://example.invalid/fixture.git' }]]) {
      const response = await other.request(path, method, body);
      assert.equal(response.status, 409, JSON.stringify(response));
      assert.equal(response.body.code, 'plugin_runtime_owned');
    }
    for (const command of ['start', 'uninstall']) assert.equal((await other.command(command)).code, 'plugin_runtime_owned');
    assert.equal((await other.command('boot')).success, true);
    assert.equal(config().fixture.enabled, true); assert.equal(existsSync(directory), true);
    const observation = await other.request('/');
    assert.equal(observation.body.runtimeOwnership.local, false);
    assert.equal(observation.body.runtimeOwnership.state, 'active');
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: false })).status, 200);
    assert.equal(config().fixture.enabled, false);
  });
});

for (const fault of ['before', 'after']) test(`runtime success then ${fault}-publication failure returns and retains unknown`, { timeout: 30000 }, async () => {
  await fixture(async ({ start, config }) => {
    const owner = await start(fault), other = await start();
    const failed = await owner.request('/fixture/enable', 'PUT', { enabled: true });
    assert.equal(failed.status, 503); assert.equal(failed.body.code, 'result_unknown');
    assert.equal(failed.body.result.status, 'result_unknown');
    assert.equal(failed.body.runtime.serverRunning, true);
    assert.equal(config().fixture.enabled, fault === 'after');
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: false })).body.code, 'result_unknown');
    assert.equal((await other.request('/fixture', 'DELETE')).body.code, 'result_unknown');
    assert.equal((await owner.request('/')).body.runtimeOwnership.state, 'result_unknown');
    assert.equal((await owner.command('port')).port, null, 'unknown owner must not publish a port to HTTP/WS consumers');
    owner.child.send('shutdown'); assert.equal((await owner.done).code, 0);
    assert.equal((await other.command('start')).code, 'result_unknown', 'clean process exit cannot clear configuration uncertainty');
  });
});

test('direct loader uninstall after file deletion and failed configuration publication reports unknown', { timeout: 30000 }, async () => {
  await fixture(async ({ start, directory }) => {
    const owner = await start('before');
    const failed = await owner.command('uninstall');
    assert.equal(failed.code, 'result_unknown');
    assert.equal(existsSync(directory), false);
    assert.equal((await owner.request('/')).body.runtimeOwnership.state, 'result_unknown');
  });
});

test('successful runtime stop followed by failed config commit is also unknown', { timeout: 30000 }, async () => {
  await fixture(async ({ start, config }) => {
    const owner = await start();
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    await owner.command('fault:before');
    const failed = await owner.request('/fixture/enable', 'PUT', { enabled: false });
    assert.equal(failed.status, 503); assert.equal(failed.body.result.status, 'result_unknown');
    assert.equal(failed.body.runtime.serverRunning, false);
    assert.equal(config().fixture.enabled, true);
    assert.equal((await owner.command('start')).code, 'result_unknown');
  });
});

test('abrupt owner exit is not treated as proof of plugin drain', { timeout: 30000 }, async () => {
  await fixture(async ({ start }) => {
    const owner = await start(), other = await start();
    assert.equal((await owner.command('claim')).success, true);
    owner.child.kill('SIGKILL'); await owner.done;
    assert.equal((await other.command('start')).code, 'result_unknown');
    assert.equal((await other.request('/')).body.runtimeOwnership.state, 'result_unknown');
  });
});

test('confirmed shutdown releases ownership for a second process', { timeout: 30000 }, async () => {
  await fixture(async ({ start }) => {
    const owner = await start(), other = await start();
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    owner.child.send('shutdown'); assert.equal((await owner.done).code, 0);
    assert.equal((await other.request('/fixture/enable', 'PUT', { enabled: false })).status, 200);
  });
});

test('one owner serializes enable and pre-delete refusal while retaining the optional server', { timeout: 30000 }, async () => {
  await fixture(async ({ start, directory, config }) => {
    const owner = await start();
    const enabled = owner.request('/fixture/enable', 'PUT', { enabled: true });
    const deadline = Date.now() + 5000;
    while (!existsSync(join(directory, '../../../plugin.pid'))) {
      assert.ok(Date.now() < deadline, 'enable reaches plugin startup before uninstall is submitted');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const removed = owner.request('/fixture', 'DELETE');
    assert.equal((await enabled).status, 200); assert.equal((await removed).status, 503);
    assert.equal(existsSync(directory), true); assert.equal(config().fixture.enabled, true);
    assert.equal((await owner.request('/fixture/rpc/ping')).status, 200);
  });
});

test('stop admission hides the plugin port before physical exit', { timeout: 30000 }, async () => {
  await fixture(async ({ start }) => {
    const owner = await start();
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    const stopping = owner.command('stop-observe');
    const observed = await stopping;
    assert.equal(observed.type, 'stopping');
    assert.equal(observed.port, null, 'a new WS consumer must not acquire a draining process');
  });
});

test('local unknown survives failure to publish the ownership diagnostic', { timeout: 30000 }, async () => {
  await fixture(async ({ start }) => {
    const owner = await start();
    assert.equal((await owner.command('claim')).success, true);
    const observed = await owner.command('unknown-diagnostic-failure');
    assert.equal(observed.ownership.state, 'result_unknown');
    assert.match(observed.ownership.reason, /injected unknown/);
    assert.equal((await owner.command('start')).code, 'result_unknown');
  });
});

test('failed OS spawn leaves no phantom runtime and retry starts a real server', { timeout: 30000 }, async () => {
  await fixture(async ({ start, config }) => {
    const owner = await start();
    await owner.command('spawn-unavailable');
    const failed = await owner.request('/fixture/enable', 'PUT', { enabled: true });
    assert.equal(failed.status, 503);
    assert.equal(failed.body.runtime.serverRunning, false, 'spawn rejection cannot leave a running entry');
    assert.equal(config().fixture.enabled, false);
    await owner.command('spawn-restore');
    const retried = await owner.request('/fixture/enable', 'PUT', { enabled: true });
    assert.equal(retried.status, 200);
    assert.equal(retried.body.activation.status, 'published');
    assert.equal((await owner.request('/fixture/rpc/ping')).body, 'fixture');
    assert.equal((await owner.request('/')).body.plugins[0].serverRunning, true);
  });
});

test('readiness timeout confirms process exit before failed enable and permits a real retry', { timeout: 30000 }, async () => {
  await fixture(async ({ home, start, directory, config }) => {
    const entry = join(directory, 'server.mjs');
    const readySource = readFileSync(entry, 'utf8');
    writeFileSync(entry, `import fs from 'node:fs';
fs.writeFileSync(${JSON.stringify(join(home, 'plugin.pid'))}, String(process.pid));
process.on('SIGTERM',()=>{}); setInterval(()=>{},1000);`);
    const owner = await start();
    const failed = await owner.request('/fixture/enable', 'PUT', { enabled: true });
    assert.equal(failed.status, 503);
    assert.equal(failed.body.runtime.serverRunning, false, 'failed startup must finish physical retirement before returning');
    const pid = Number(readFileSync(join(home, 'plugin.pid'), 'utf8'));
    assert.equal(identities.getProcessIdentity(pid), undefined, 'timed-out plugin must have exited');
    assert.equal(config().fixture.enabled, false);
    writeFileSync(entry, readySource);
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    assert.equal((await owner.request('/fixture/rpc/ping')).body, 'fixture');
  });
});

for (const method of ['POST']) test(`unconfirmed stop during ${method} persists unknown before further admission`, { timeout: 30000 }, async () => {
  await fixture(async ({ home, start, directory, config }) => {
    const owner = await start(), other = await start();
    assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    await owner.command('stop-signals-refuse');
    try {
      const failed = await owner.request(method === 'POST' ? '/fixture/update' : '/fixture', method);
      assert.equal(failed.status, 503);
      assert.equal(failed.body.code, 'result_unknown');
      assert.equal(existsSync(directory), true, 'unconfirmed stop must precede file mutation');
      assert.equal(config().fixture.enabled, true);
      assert.equal((await owner.request('/')).body.runtimeOwnership.state, 'result_unknown');
      assert.equal((await owner.command('claim')).code, 'result_unknown');
      assert.equal((await other.command('claim')).code, 'result_unknown');
      assert.equal((await owner.command('port')).port, null);
    } finally {
      await owner.command('stop-signals-restore');
      const pid = Number(readFileSync(join(home, 'plugin.pid'), 'utf8'));
      const deadline = Date.now() + 5000;
      while (identities.getProcessIdentity(pid)) {
        assert.ok(Date.now() < deadline, 'fixture exits after signal injection is removed');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    assert.equal((await other.command('claim')).code, 'result_unknown', 'late process exit alone cannot reconcile the failed operation');
  });
});

for (const operation of ['install', 'update']) test(`${operation} unconfirmed startup never reports published activation`, { timeout: 30000 }, async () => {
  await fixture(async ({ home, start, directory }) => {
    const owner = await start(), other = await start();
    if (operation === 'update') assert.equal((await owner.request('/fixture/enable', 'PUT', { enabled: true })).status, 200);
    else rmSync(directory, { recursive: true });
    mkdirSync(join(home, 'bin'));
    const stalled = `import fs from 'node:fs';
fs.writeFileSync(process.env.HOME+'/plugin.pid',String(process.pid));
fs.writeFileSync(process.env.HOME+'/startup.pid',String(process.pid));
setInterval(()=>{},1000);`;
    const git = `#!${process.execPath}\nimport fs from 'node:fs'; import path from 'node:path';
const target = process.argv[2] === 'clone' ? process.argv.at(-1) : process.cwd();
fs.mkdirSync(target,{recursive:true});
fs.writeFileSync(path.join(target,'manifest.json'),JSON.stringify({name:'fixture',displayName:'Fixture',entry:'index.js',server:'server.mjs'}));
fs.writeFileSync(path.join(target,'server.mjs'),${JSON.stringify(stalled)});`;
    writeFileSync(join(home, 'bin/git'), git, { mode: 0o700 });
    await owner.command('startup-signals-refuse');
    try {
      const response = await owner.request(operation === 'install' ? '/install' : '/fixture/update', 'POST',
        operation === 'install' ? { url: 'https://example.invalid/fixture.git' } : undefined);
      assert.equal(response.status, 503, JSON.stringify(response));
      assert.equal(response.body.success, false);
      assert.equal(response.body.code, 'result_unknown');
      assert.equal(response.body.result.status, 'result_unknown');
      assert.equal(response.body.publication.status, 'published');
      assert.equal(response.body.activation.status, 'result_unknown');
      assert.equal(response.body.activation.restartRequired, true);
      assert.equal(existsSync(directory), true, 'published plugin files remain inspectable');
      assert.equal((await owner.request('/')).body.runtimeOwnership.state, 'result_unknown');
      assert.equal((await owner.command('port')).port, null);
      assert.equal((await other.command('claim')).code, 'result_unknown');
    } finally {
      await owner.command('stop-signals-restore');
      const pid = Number(readFileSync(join(home, 'startup.pid'), 'utf8'));
      const deadline = Date.now() + 5000;
      while (identities.getProcessIdentity(pid)) {
        assert.ok(Date.now() < deadline, 'owned nonready plugin exits after signal injection removed');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
  });
});
