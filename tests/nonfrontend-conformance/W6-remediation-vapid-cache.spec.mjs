import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/vapid-keys.js';
const source = readFileSync(file, 'utf8');
const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const body = ast.statements.filter(node => !ts.isImportDeclaration(node) && !ts.isExportDeclaration(node))
  .map(node => node.getText(ast)).join('\n');

function fixture({ row = null, failure } = {}) {
  const calls = [];
  const keys = { publicKey: 'controlled-public', privateKey: 'controlled-private' };
  let rejected = false;
  const db = { prepare(sql) {
    calls.push(['prepare', sql]);
    return {
      get() { calls.push(['get']); if (failure?.stage === 'get' && !rejected) { rejected = true; throw failure.reason; } return row; },
      run(...values) { calls.push(['run', ...values]); if (failure?.stage === 'run' && !rejected) { rejected = true; throw failure.reason; } },
    };
  } };
  const webPush = {
    generateVAPIDKeys() {
      calls.push(['generate']);
      if (failure?.stage === 'generate' && !rejected) { rejected = true; throw failure.reason; }
      return keys;
    },
    setVapidDetails(...args) { calls.push(['configure', ...args]); },
  };
  const api = vm.runInNewContext(body + '\n({ ensureVapidKeys, getPublicKey, configureWebPush });',
    { db, webPush, console: { log() {} } });
  return { api, calls, keys };
}

test('VAPID existing row is reused by all original consumers without generation or persistence', () => {
  const f = fixture({ row: { public_key: 'stored-public', private_key: 'stored-private' } });
  const selected = f.api.ensureVapidKeys();
  assert.equal(selected.publicKey, 'stored-public');
  assert.equal(selected.privateKey, 'stored-private');
  assert.equal(f.api.ensureVapidKeys(), selected);
  assert.equal(f.api.getPublicKey(), 'stored-public');
  f.api.configureWebPush();
  assert.deepEqual(f.calls.map(call => call[0]), ['prepare', 'get', 'configure']);
  assert.deepEqual(f.calls.at(-1), ['configure', 'mailto:noreply@pilotdeck.local', 'stored-public', 'stored-private']);
});

test('VAPID absent row publishes the exact controlled key pair only after persistence succeeds', () => {
  const f = fixture();
  assert.equal(f.api.ensureVapidKeys(), f.keys);
  assert.equal(f.api.ensureVapidKeys(), f.keys);
  f.api.configureWebPush();
  assert.deepEqual(f.calls.map(call => call[0]), ['prepare', 'get', 'generate', 'prepare', 'run', 'configure']);
  assert.match(f.calls[0][1], /ORDER BY id DESC LIMIT 1/);
  assert.deepEqual(f.calls[4], ['run', f.keys.publicKey, f.keys.privateKey]);
});

test('VAPID read, generation and persistence errors retain exact falsy causes and permit a later retry', () => {
  for (const stage of ['get', 'generate', 'run']) {
    for (const reason of [new Error(stage), false, null, undefined]) {
      const f = fixture({ failure: { stage, reason } });
      let threw = false;
      try { f.api.ensureVapidKeys(); } catch (error) { threw = true; assert.equal(error, reason); }
      assert.equal(threw, true);
      assert.equal(f.calls.some(call => call[0] === 'configure'), false);
      assert.equal(f.api.ensureVapidKeys(), f.keys);
      const count = f.calls.length;
      assert.equal(f.api.ensureVapidKeys(), f.keys);
      assert.equal(f.calls.length, count);
    }
  }
});

test('VAPID module-local caches are independent and do not imply cross-process exclusion', () => {
  const first = fixture(), second = fixture();
  assert.notEqual(first.api.ensureVapidKeys(), second.api.ensureVapidKeys());
  assert.equal(first.calls.filter(call => call[0] === 'generate').length, 1);
  assert.equal(second.calls.filter(call => call[0] === 'generate').length, 1);
});
