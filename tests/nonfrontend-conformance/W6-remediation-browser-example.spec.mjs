import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

for (const phase of ['success', 'stream', 'result']) for (const cleanupFails of [false, true]) test(`browser example awaits query disposal after ${phase}, cleanupFails=${cleanupFails}`, async () => {
  const source = readFileSync('packages/sdk/examples/browser-dialog.mjs', 'utf8').replace(/^import[\s\S]*?from "@pilotdeck\/sdk";\n/, '');
  const primary = new Error(`original ${phase}`); const cleanup = new Error('original cleanup'); let disposed = 0; let release;
  const gate = new Promise(resolve => { release = resolve; }); let disposalEntered;
  const entered = new Promise(resolve => { disposalEntered = resolve; });
  const queryRun = { async *[Symbol.asyncIterator]() {
    if (phase === 'stream') throw primary;
    yield { type: 'assistant.message', text: 'original answer' };
  }, async result() { if (phase === 'result') throw primary; return { status: 'completed' }; },
    async [Symbol.asyncDispose]() { disposed++; disposalEntered(); await gate; if (cleanupFails) throw cleanup; } };
  const pending = runInNewContext(`(async () => { ${source}\n })()`, {
    window: { PILOTDECK_GATEWAY_URL: 'ws://fixture', PILOTDECK_GATEWAY_TOKEN: 'fixture' },
    document: { getElementById: () => null, body: {} },
    query: () => queryRun, createDomBrowserDialogDriver: () => ({}), createBrowserUserDialogHandler: () => ({}), console: { log() {} }, Symbol,
  });
  let settled = false; pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  try {
    assert.equal(disposed, 1, 'query observation must be disposed on every completion path');
    await entered; assert.equal(settled, false); release();
    if (phase === 'success' && !cleanupFails) await pending;
    else await assert.rejects(pending, error => phase === 'success' ? error === cleanup
      : cleanupFails ? error.errors?.[0] === primary && error.errors?.[1] === cleanup : error === primary);
  } finally { release(); await pending.catch(() => {}); }
});
