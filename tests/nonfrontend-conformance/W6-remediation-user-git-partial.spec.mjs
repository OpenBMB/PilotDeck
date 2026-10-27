import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const express = createRequire(path.resolve('ui/package.json'))('express');
async function fixture(t, { failAt, dbError, spawnError } = {}) {
  const saved = [], spawns = [];
  const source = readFileSync('ui/server/routes/user.js', 'utf8').replace(/^import .*?;\n/gms, '').replace('export default router;', ';router;');
  const router = vm.runInNewContext(source, { express, process: { platform: process.platform }, Error,
    console: { log() {}, error() {} }, authenticateToken(req, _res, next) { req.user = { id: 'original-user' }; next(); },
    userDb: { updateGitConfig(...args) { if (dbError) throw dbError; saved.push(args); } },
    spawn(command, args, options) {
      spawns.push(JSON.parse(JSON.stringify({ command, args, options })));
      if (spawnError) throw spawnError;
      const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
      queueMicrotask(() => {
        if (spawns.length === failAt) { child.stderr.emit('data', Buffer.from('original Git refusal')); child.emit('close', 17); }
        else child.emit('close', 0);
      }); return child;
    },
  });
  const app = express(); app.use(express.json()); app.use('/user', router);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return { saved, spawns, async post(body = { gitName: 'Original Name', gitEmail: 'original@example.test' }) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/user/git-config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  } };
}

for (const failAt of [1, 2]) test(`User Git global write ${failAt} failure preserves saved DB and refuses success`, async t => {
  const f = await fixture(t, { failAt }); const response = await f.post();
  assert.equal(response.status, 500); assert.equal(response.body.success, false);
  assert.equal(response.body.code, 'GIT_CONFIG_APPLY_FAILED'); assert.equal(response.body.gitConfigSaved, true); assert.equal(response.body.globalApplied, false);
  assert.deepEqual(f.saved, [['original-user', 'Original Name', 'original@example.test']]);
  assert.equal(f.spawns.length, failAt); assert.match(response.body.error, /global/i);
});

test('User Git spawn acquisition failure reports saved partial outcome without retry', async t => {
  const f = await fixture(t, { spawnError: new Error('original spawn failure') }); const response = await f.post();
  assert.equal(response.status, 500); assert.equal(response.body.gitConfigSaved, true); assert.equal(response.body.globalApplied, false);
  assert.equal(f.spawns.length, 1); assert.equal(f.saved.length, 1);
});

test('User Git successful writes preserve original argument boundaries and response', async t => {
  const f = await fixture(t); const response = await f.post({ gitName: 'Name $& with spaces', gitEmail: 'original@example.test' });
  assert.equal(response.status, 200); assert.equal(response.body.success, true);
  assert.deepEqual(f.spawns.map(item => item.args), [['config', '--global', 'user.name', 'Name $& with spaces'], ['config', '--global', 'user.email', 'original@example.test']]);
  assert.ok(f.spawns.every(item => item.command === 'git' && item.options.shell === false));
});

test('User Git malformed input and database refusal never start global writes', async t => {
  const f = await fixture(t);
  assert.equal((await f.post({ gitName: 'name', gitEmail: 'bad' })).status, 400);
  assert.equal((await f.post({ gitEmail: 'a@example.test' })).status, 400);
  assert.deepEqual(f.saved, []); assert.deepEqual(f.spawns, []);
  const failing = await fixture(t, { dbError: new Error('original DB failure') });
  assert.equal((await failing.post()).status, 500); assert.deepEqual(failing.spawns, []);
});
