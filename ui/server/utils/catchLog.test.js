import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { logUiServerCatch } from './catchLog.js';

test('ESM and CommonJS use the same failure-contained logger', () => {
  assert.equal(createRequire(import.meta.url)('./catchLog.cjs').logUiServerCatch, logUiServerCatch);
  const write = process.stderr.write;
  const entries = [];
  process.stderr.write = chunk => { entries.push(JSON.parse(chunk)); return true; };
  try {
    logUiServerCatch('server.test', Object.assign(new Error('Bearer sensitive-request'), { code: 'ENOENT' }));
    assert.deepEqual(entries[0], { source: 'pilotdeck.ui.catch', level: 'debug', operation: 'server.test', error: { name: 'Error', code: 'ENOENT' } });
  } finally { process.stderr.write = write; }
});

test('hostile getters and failing stderr never replace original throw or fallback', () => {
  const write = process.stderr.write;
  process.stderr.write = () => { throw new Error('stderr failure'); };
  const original = new Error('caller failure');
  const hostile = new Proxy({}, { getPrototypeOf() { throw new Error('proxy failure'); } });
  const context = new Proxy({}, { get() { throw new Error('context failure'); } });
  const run = rethrow => {
    try { throw original; }
    catch (caught) {
      logUiServerCatch('server.caller', hostile, context);
      if (rethrow) throw caught;
      return 'fallback';
    }
  };
  try {
    assert.equal(run(false), 'fallback');
    assert.throws(() => run(true), error => error === original);
  } finally { process.stderr.write = write; }
});
