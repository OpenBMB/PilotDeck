import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function gate() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function fixture() {
  const pending = [], errors = [], events = []; let quitting = false, destroyed = false, reloads = 0;
  const webContents = Object.assign(new EventEmitter(), { reload() { reloads++; } });
  const window = Object.assign(new EventEmitter(), { webContents, isDestroyed: () => destroyed });
  const source = readFileSync('apps/desktop/src/rendererRecovery.ts', 'utf8')
    .replace(/^import .*?;\n/gms, '').replace('export function ', 'function ');
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const install = vm.runInNewContext(compiled + '\ninstallRendererRecovery', { logDesktopCatch: (...args) => errors.push(args) });
  install(window, { isQuitting: () => quitting, isChinese: () => false,
    showDialog(options) { const task = gate(); pending.push({ ...task, options }); return task.promise; },
    log: (...args) => events.push(args),
  });
  return { window, webContents, pending, errors, events, reloads: () => reloads,
    quit() { quitting = true; }, destroy() { destroyed = true; }, crash() { webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 }); } };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

for (const retire of ['quit', 'destroy']) test(`Renderer recovery held dialog refuses reload after ${retire}`, async () => {
  const f = fixture(); f.crash(); assert.equal(f.pending.length, 1);
  f[retire](); f.pending[0].resolve({ response: 0 }); await tick();
  assert.equal(f.reloads(), 0); assert.deepEqual(f.errors, []);
  f.window.emit('unresponsive'); assert.equal(f.pending.length, 1);
});

test('Renderer recovery coalesces pending crash and unresponsive dialog then reopens after refusal', async () => {
  const f = fixture(); f.crash(); f.window.emit('unresponsive'); f.crash();
  assert.equal(f.pending.length, 1); assert.equal(f.reloads(), 0);
  f.pending[0].resolve({ response: 1 }); await tick(); assert.equal(f.reloads(), 0);
  f.window.emit('unresponsive'); assert.equal(f.pending.length, 2);
  f.pending[1].resolve({ response: 0 }); await tick(); assert.equal(f.reloads(), 1);
});

test('Renderer recovery rejected dialog preserves error and releases pending-dialog admission', async () => {
  const f = fixture(); const error = new Error('original native dialog failure');
  f.crash(); f.pending[0].reject(error); await tick();
  assert.equal(f.errors.length, 1); assert.equal(f.errors[0][2], error); assert.equal(f.reloads(), 0);
  f.crash(); assert.equal(f.pending.length, 2); f.pending[1].resolve({ response: 1 }); await tick();
});

test('Renderer recovery clean exit and already-retired window acquire no dialog', () => {
  const f = fixture(); f.webContents.emit('render-process-gone', {}, { reason: 'clean-exit', exitCode: 0 });
  assert.equal(f.pending.length, 0); f.quit(); f.crash(); assert.equal(f.pending.length, 0);
});

test('Renderer recovery original shortcuts ignore IME, repeat, alt and non-keydown input', () => {
  const f = fixture(); let prevented = 0; const event = { preventDefault() { prevented++; } };
  for (const input of [{ key: 'F5', isComposing: true }, { key: 'F5', isAutoRepeat: true }, { key: 'F5', alt: true }, { key: 'r' }, { key: 'F5', type: 'keyUp' }]) {
    f.webContents.emit('before-input-event', event, { type: 'keyDown', ...input });
  }
  assert.equal(f.reloads(), 0); assert.equal(prevented, 0);
  for (const input of [{ key: 'F5' }, { key: 'r', control: true }, { key: 'R', meta: true }]) {
    f.webContents.emit('before-input-event', event, { type: 'keyDown', ...input });
  }
  assert.equal(f.reloads(), 3); assert.equal(prevented, 3);
});
